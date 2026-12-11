import unittest
from uuid import uuid4
from unittest.mock import AsyncMock, patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx import Response
from app import app
from commercial import router


class CommercialTests(unittest.TestCase):
    def setUp(self):
        self.db = AsyncMock()
        local = FastAPI()
        local.include_router(router(self.db, lambda: True))
        self.client = TestClient(local)
        self.data = dict(tipo="prospecto", empresa="PRUEBA DSIE", fuente="Ficticia")
        self.path = "/api/crm/comercial"

    def test_private(self):
        self.assertEqual(TestClient(app).get(self.path).status_code, 401)

    def test_duplicate(self):
        self.db.return_value = Response(200, json=[])
        self.assertEqual(self.client.post(self.path, json=self.data).json(), {"inserted":False})

    def test_procurement_required(self):
        self.assertEqual(self.client.post(self.path, json={**self.data,"tipo":"sicop"}).status_code,422)
        self.db.assert_not_called()

    def test_stale_revision(self):
        self.db.return_value = Response(200,json=[])
        response=self.client.put(f"{self.path}/{uuid4()}?revision=1",json=self.data)
        self.assertEqual(response.status_code,409)

    def test_quote_error(self):
        from fastapi import HTTPException
        with patch("app.database", side_effect=HTTPException(503)):
            response=TestClient(app).post("/api/quotes",json=dict(request_id=str(uuid4()),service="Prueba",
                province="Cartago",name="PRUEBA",contact="demo@example.invalid",detail="Ficticia",consent=True))
            self.assertEqual(response.status_code,503)
