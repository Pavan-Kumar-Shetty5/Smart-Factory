import time


# ==========================================
# 1. STATION NODE
# ==========================================

class StationNode:

    def __init__(self, station_id, name, description):

        self.station_id = station_id
        self.name = name
        self.description = description

        self.next_station = None
        self.prev_station = None

    def to_dict(self):
        return {
            "station_id": self.station_id,
            "name": self.name,
            "description": self.description,
        }


# ==========================================
# 2. DOUBLY LINKED LIST
# ==========================================

class LinkedAssemblyLine:

    def __init__(self):

        self.stn1 = StationNode(
            "STN_1",
            "Station 1: Frame & Chassis Assembly",
            "Mounts structural body & base chassis"
        )

        self.stn2 = StationNode(
            "STN_2",
            "Station 2: Battery & Motor Fitting",
            "Installs power system & motor linkages"
        )

        self.stn3 = StationNode(
            "STN_3",
            "Station 3: Quality Check & Finishing",
            "Inspects wiring & applies final polish"
        )

        # STN_1 ⇄ STN_2
        self.stn1.next_station = self.stn2
        self.stn2.prev_station = self.stn1

        # STN_2 ⇄ STN_3
        self.stn2.next_station = self.stn3
        self.stn3.prev_station = self.stn2

        self.head = self.stn1
        self.tail = self.stn3

    def get_all_stations(self):

        stations = []
        current = self.head

        while current:
            stations.append(current)
            current = current.next_station

        return stations

    def add_station(self, station_id, name, description):

        current = self.head
        while current:
            if current.station_id == station_id:
                return False, f"Station ID '{station_id}' already exists!"
            current = current.next_station

        new_node = StationNode(station_id, name, description)

        if not self.head:
            self.head = new_node
            self.tail = new_node
        else:
            self.tail.next_station = new_node
            new_node.prev_station = self.tail
            self.tail = new_node

        return True, f"Added station '{name}' to the line!"

    def delete_station(self, station_id):

        if not self.head:
            return False, "Assembly line is empty!"

        current = self.head
        while current and current.station_id != station_id:
            current = current.next_station

        if not current:
            return False, f"Station ID '{station_id}' not found!"

        if self.head == self.tail:
            return False, "Cannot delete the last remaining station in the line!"

        if current.prev_station:
            current.prev_station.next_station = current.next_station
        else:
            self.head = current.next_station

        if current.next_station:
            current.next_station.prev_station = current.prev_station
        else:
            self.tail = current.prev_station

        return True, f"Successfully removed station '{current.name}'!"


# ==========================================
# 3. SMART FACTORY ENGINE
# ==========================================

class SmartFactoryEngine:

    def __init__(self):

        self.assembly_line = LinkedAssemblyLine()

        self.waiting_orders = [
            {"id": 101, "name": "Smart Toy Car"},
            {"id": 102, "name": "Smart Drone"},
            {"id": 103, "name": "Robotic Arm Kit"},
        ]

        self.active_order = None
        self.current_node = None

        self.history = []

        self.completed_orders = []

        self.logs = []

    def log(self, message):

        timestamp = time.strftime("%H:%M:%S")

        self.logs.insert(
            0,
            f"[{timestamp}] {message}"
        )

    def add_waiting_order(self, order_id, product_name):

        self.waiting_orders.append({
            "id": order_id,
            "name": product_name
        })

        self.log(
            f"ORDER DESK: Added Order #{order_id} ({product_name})"
        )

    def start_next_order(self):

        if self.active_order is not None:
            return False, "An order is already active!"

        if not self.waiting_orders:
            return False, "Waiting line is empty!"

        if not self.assembly_line.head:
            return False, "No workstations available in the assembly line!"

        self.active_order = self.waiting_orders.pop(0)
        self.current_node = self.assembly_line.head
        self.history = [self.current_node.station_id]

        self.log(
            f"PRODUCTION START: Order #{self.active_order['id']} "
            f"loaded into {self.current_node.name}."
        )

        return True, f"Started Order #{self.active_order['id']}"

    def advance_order(self):

        if self.active_order is None:
            return False, "No active order."

        if self.current_node.next_station:
            self.current_node = self.current_node.next_station
            self.history.append(self.current_node.station_id)

            self.log(
                f"LINE ADVANCE: Order #{self.active_order['id']} "
                f"moved to {self.current_node.name}."
            )

            return True, f"Advanced to {self.current_node.name}"

        return False, "Order is already at the final station."

    def backtrack_order(self):

        if self.active_order is None:
            return False, "No active order."

        if self.current_node.prev_station:
            self.current_node = self.current_node.prev_station
            self.history.append(f"{self.current_node.station_id} (REWORK)")

            self.log(
                f"QUALITY DEFECT: Order #{self.active_order['id']} "
                f"sent back to {self.current_node.name}."
            )

            return True, f"Returned to {self.current_node.name}"

        return False, "Order is already at Station 1."

    def complete_active_order(self):

        if self.active_order is None:
            return False, "No active order."

        tail = self.assembly_line.tail

        # An order can only finish once it has moved through every
        # workstation on the line, i.e. it has reached the tail node.
        # Since current_node only ever moves one station at a time
        # (advance_order / backtrack_order), reaching the tail
        # guarantees every station in between was visited.
        if not tail or self.current_node.station_id != tail.station_id:
            remaining = tail.name if tail else "the final station"
            return False, (
                f"Order #{self.active_order['id']} must pass through every "
                f"workstation before it can be completed. It's currently at "
                f"{self.current_node.name}; still needs to reach {remaining}."
            )

        finished = self.active_order
        self.completed_orders.append(finished)

        self.log(
            f"PRODUCTION COMPLETE: "
            f"Order #{finished['id']} ({finished['name']})"
        )

        self.active_order = None
        self.current_node = None
        self.history = []

        return True, f"Finished Order #{finished['id']}!"

    # ---------- serialization for the API layer ----------

    def to_state_dict(self):

        stations = [s.to_dict() for s in self.assembly_line.get_all_stations()]
        tail = self.assembly_line.tail

        can_finish = bool(
            self.current_node and tail
            and self.current_node.station_id == tail.station_id
        )

        return {
            "stations": stations,
            "waiting_orders": self.waiting_orders,
            "active_order": self.active_order,
            "current_station_id": self.current_node.station_id if self.current_node else None,
            "history": self.history,
            "completed_orders": self.completed_orders,
            "logs": self.logs,
            "can_advance": bool(self.current_node and self.current_node.next_station),
            "can_rework": bool(self.current_node and self.current_node.prev_station),
            "can_finish": can_finish,
            "final_station_name": tail.name if tail else None,
        }