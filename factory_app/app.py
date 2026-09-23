from flask import Flask, jsonify, request, render_template

from factory_engine import SmartFactoryEngine

app = Flask(__name__)

# Single in-memory engine instance shared by all requests.
# (Swap for a per-session or per-user store if you need multi-user isolation.)
engine = SmartFactoryEngine()


def state_response(success=True, message=""):
    return jsonify({
        "success": success,
        "message": message,
        "state": engine.to_state_dict(),
    })


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/state", methods=["GET"])
def get_state():
    return state_response()


@app.route("/api/orders", methods=["POST"])
def add_order():
    data = request.get_json(silent=True) or {}
    order_id = data.get("id")
    name = (data.get("name") or "").strip()

    if order_id is None or not name:
        return state_response(False, "Order ID and product name are required."), 400

    try:
        order_id = int(order_id)
    except (TypeError, ValueError):
        return state_response(False, "Order ID must be a number."), 400

    engine.add_waiting_order(order_id, name)
    return state_response(True, f"Added #{order_id} ({name})")


@app.route("/api/orders/start", methods=["POST"])
def start_order():
    ok, msg = engine.start_next_order()
    return state_response(ok, msg), (200 if ok else 400)


@app.route("/api/orders/advance", methods=["POST"])
def advance_order():
    ok, msg = engine.advance_order()
    return state_response(ok, msg), (200 if ok else 400)


@app.route("/api/orders/rework", methods=["POST"])
def rework_order():
    ok, msg = engine.backtrack_order()
    return state_response(ok, msg), (200 if ok else 400)


@app.route("/api/orders/finish", methods=["POST"])
def finish_order():
    ok, msg = engine.complete_active_order()
    return state_response(ok, msg), (200 if ok else 400)


@app.route("/api/stations", methods=["POST"])
def add_station():
    data = request.get_json(silent=True) or {}
    station_id = (data.get("station_id") or "").strip()
    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()

    if not station_id or not name:
        return state_response(False, "Station ID and name are required."), 400

    ok, msg = engine.assembly_line.add_station(station_id, name, description)
    if ok:
        engine.log(f"LINE CONFIG: Added {name} ({station_id})")

    return state_response(ok, msg), (200 if ok else 400)


@app.route("/api/stations/<station_id>", methods=["DELETE"])
def delete_station(station_id):
    if (
        engine.active_order
        and engine.current_node
        and engine.current_node.station_id == station_id
    ):
        return state_response(
            False, "Cannot delete a station while an order is actively inside it!"
        ), 400

    ok, msg = engine.assembly_line.delete_station(station_id)
    if ok:
        engine.log(f"LINE CONFIG: Removed Station {station_id}")

    return state_response(ok, msg), (200 if ok else 400)


if __name__ == "__main__":
    app.run(debug=True, port=5000)
