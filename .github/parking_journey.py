"""Exercise a fresh seeded Compose deployment with simulated camera observations."""
import json
import os
import secrets
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4


def api(path, body=None, headers=None, expected_error=None):
    request = Request("http://127.0.0.1:8088/api/" + path,
                      data=json.dumps(body).encode() if body is not None else None,
                      headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urlopen(request, timeout=10) as response:
            result = json.load(response)
    except HTTPError as error:
        if error.code == expected_error:
            return
        raise
    assert expected_error is None, (path, expected_error)
    return result


def bearer(token):
    return {"Authorization": "Bearer " + token}


def main():
    driver = bearer(api("auth/register", {"name": "Test Driver", "email": uuid4().hex + "@example.test",
                                         "password": secrets.token_urlsafe(18)})["token"])
    cashier = bearer(api("auth/login", {"email": "manager@parking.local",
                                        "password": os.environ["MANAGER_PASSWORD"]})["token"])
    camera = {"X-API-Key": os.environ["PARKING_GATE_KEY"]}
    plate, other = "DL01QA1234", "DL01QA1235"
    vehicle = api("vehicles", {"plateNumber": plate, "type": "CAR"}, driver)
    api("vehicles", {"plateNumber": other, "type": "CAR"}, driver)
    lot = api("parking/lots", headers=driver)[0]["id"]
    slots_path = f"parking/lots/{lot}/slots"
    bay = next(s for s in api(slots_path, headers=driver) if s["status"] == "AVAILABLE" and s["slotType"] == "CAR")

    def status():
        return next(s["status"] for s in api(slots_path, headers=driver) if s["id"] == bay["id"])

    def scan(direction, expected, number=plate, confidence=.99):
        result = api("detection/" + direction, {"plate": number, "confidence": confidence}, camera)
        assert result["decision"] == expected, result

    def visit():
        return api("visits", headers=driver)[0]

    api("reservations", {"vehicleId": vehicle["id"], "slotId": bay["id"]}, driver)
    assert status() == "RESERVED"
    api("detection/entry", {"plate": plate, "confidence": .99}, driver, 403)
    scan("entry", "RETRY", confidence=.2)
    assert api("visits", headers=driver) == []
    scan("entry", "APPROVED")
    assert visit()["bay"] == bay["code"]
    for point, is_bay in [(bay["section"], False), (bay["code"], True)]:
        api("detection/checkpoint", {"plate": plate, "confidence": .99, "lotId": lot,
                                    "checkpoint": point, "bayCamera": is_bay}, camera)
        assert visit()["checkpoint"] == point
    assert status() == "OCCUPIED"
    scan("exit", "DENIED")
    current = visit()
    pay = f"manager/visits/{current['id']}/cash/"
    api(pay + str(current["rupees"]), {}, driver, 403)
    api(pay + str(current["rupees"] + 1), {}, cashier, 409)
    assert api(pay + str(current["rupees"]), {}, cashier)["paid"]
    scan("exit", "DENIED", other)
    assert visit()["id"] == current["id"] and status() == "OCCUPIED"
    scan("exit", "APPROVED")
    assert api("visits", headers=driver) == [] and status() == "AVAILABLE"
    scan("entry", "APPROVED", other)
    walk_in = visit()
    assert walk_in["bay"] is None
    api(f"manager/visits/{walk_in['id']}/cash/{walk_in['rupees']}", {}, cashier)
    scan("exit", "APPROVED", other)
    assert api("visits", headers=driver) == [] and status() == "AVAILABLE"
    print("Reserved and unassigned walk-in journeys passed, including gate and payment safeguards.")


if __name__ == "__main__":
    main()
