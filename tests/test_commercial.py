from unittest import TestCase
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

import app
from commercial import Upload, csv_cell, parse_upload, unique_key


class CommercialTest(TestCase):
    def setUp(self):
        self.client = TestClient(app.app)
        app.attempts.clear()

    def test_private_endpoints_require_session(self):
        for path in ("leads", "commercial/prospectos", "commercial/sicop/export", "commercial/schema"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(f"/api/crm/{path}").status_code, 401)

    def test_invalid_login_omits_credentials(self):
        email = "ficticio@example.invalid"
        with patch.object(app, "auth", AsyncMock(return_value=httpx.Response(401))):
            response = self.client.post("/api/crm/session", json={"email": email, "password": "test"})
        self.assertEqual(response.status_code, 401)
        self.assertNotIn(email, response.text)

    def quote(self):
        return {
            "request_id": str(uuid4()), "service": "Diseño", "province": "San José",
            "name": "FICTICIO PRUEBA", "contact": "ficticio@example.invalid",
            "detail": "Prueba local", "consent": True,
        }

    def test_confirmation_follows_database_write(self):
        payload = self.quote()
        payload["project_context"] = {
            "company": "FICTICIO", "stage": "Diseño",
            "question": "¿Qué instalación necesita?", "answer": "Prueba local",
        }
        database = AsyncMock(return_value=httpx.Response(201))
        with patch.object(app, "database", database):
            response = self.client.post("/api/quotes", json=payload)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"received": True})
        sent = database.await_args.kwargs["json"]
        self.assertEqual(sent["source_id"], payload["request_id"])
        self.assertEqual(sent["project_context"], payload["project_context"])

    def test_rejected_quote_never_confirms_or_writes(self):
        database = AsyncMock()
        for fields in ({"company_website": "trap"}, {"consent": False}, {"contact": "invalid"}):
            with self.subTest(fields=fields), patch.object(app, "database", database):
                response = self.client.post("/api/quotes", json={**self.quote(), **fields})
                self.assertEqual(response.status_code, 422)
                self.assertNotIn("received", response.json())
        database.assert_not_awaited()

    def test_csv_normalization_and_formula_safety(self):
        records = parse_upload("prospectos", Upload(
            format="csv", content="empresa,fuente,ubicacion\n FICTICIO QA ,Fuente,San José\nficticio qa,Fuente,san josé\n",
        ))
        self.assertEqual(unique_key("prospectos", records[0]), unique_key("prospectos", records[1]))
        self.assertEqual(csv_cell("  =1+2"), "'  =1+2")
        self.assertEqual(csv_cell(42), 42)

    def test_csv_rejects_invalid_records(self):
        with self.assertRaisesRegex(ValueError, "Fila 2"):
            parse_upload("prospectos", Upload(
                format="csv", content="empresa,fuente\nFICTICIO,Fuente\nFICTICIO 2,\n",
            ))

    def test_sicop_json(self):
        records = parse_upload("sicop", Upload(
            format="json", content='[{"procedimiento":"FICTICIO","institucion":"QA","objeto":"Prueba"}]',
        ))
        self.assertEqual(records[0]["procedimiento"], "FICTICIO")
