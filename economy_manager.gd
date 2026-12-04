extends Node
class_name EconomyManager

## Pengelola Ekonomi Rupiah (Rp) & Statistik Harian Kampungku:
## - Menyimpan saldo uang pemain, total pendapatan/pengeluaran, serta catatan transaksi harian.
## - Terhubung ke Ladang (mencatat panen harian) & dipakai oleh ShopUI, DailySummaryUI, dan SaveManager.

@export var starting_money: int = 15000
@export var ladang_path: NodePath = ^"../Ladang"
@export var inventory_path: NodePath = ^"../InventoryData"

var money: int = 15000
var total_earned: int = 0
var total_spent: int = 0
var total_crops_sold: int = 0
var total_crops_harvested: int = 0

var daily_earnings: int = 0
var daily_spent: int = 0
# item_id -> { "name": String, "qty": int, "revenue": int }
var daily_sold_items: Dictionary = {}
# item_id -> { "name": String, "qty": int, "cost": int }
var daily_bought_items: Dictionary = {}
# item_id -> { "name": String, "qty": int }
var daily_harvested_items: Dictionary = {}

var _ladang: Node = null
var _inventory: Node = null

signal money_changed(new_money: int, delta: int)
signal transaction_completed(kind: String, item_id: String, qty: int, total_rp: int)


func _ready() -> void:
	money = maxi(0, starting_money)
	_ladang = get_node_or_null(ladang_path)
	_inventory = get_node_or_null(inventory_path)
	if not _ladang and get_parent():
		_ladang = get_parent().get_node_or_null("Ladang")
	if not _inventory and get_parent():
		_inventory = get_parent().get_node_or_null("InventoryData")

	if _ladang and _ladang.has_signal("tanaman_dipanen"):
		if not _ladang.is_connected("tanaman_dipanen", _on_tanaman_dipanen):
			_ladang.connect("tanaman_dipanen", _on_tanaman_dipanen)


static func format_rupiah(amount: int, show_plus: bool = false) -> String:
	var negative := amount < 0
	var abs_val: int = absi(amount)
	var raw := str(abs_val)
	var parts: Array[String] = []
	var idx := raw.length()
	while idx > 0:
		var start := maxi(0, idx - 3)
		parts.push_front(raw.substr(start, idx - start))
		idx = start
	var formatted := ".".join(parts)
	if negative:
		return "-Rp %s" % formatted
	if show_plus and amount > 0:
		return "+Rp %s" % formatted
	return "Rp %s" % formatted


func can_afford(cost: int) -> bool:
	return cost >= 0 and money >= cost


func add_money(amount: int, count_as_earning: bool = true) -> void:
	if amount <= 0:
		return
	money += amount
	if count_as_earning:
		total_earned += amount
		daily_earnings += amount
	money_changed.emit(money, amount)


func spend_money(amount: int) -> bool:
	if amount <= 0:
		return true
	if money < amount:
		return false
	money -= amount
	total_spent += amount
	daily_spent += amount
	money_changed.emit(money, -amount)
	return true


func record_sale(item_id: String, item_name: String, qty: int, revenue: int) -> void:
	if qty <= 0 or revenue <= 0:
		return
	add_money(revenue, true)
	total_crops_sold += qty
	var entry: Dictionary = daily_sold_items.get(item_id, {
		"name": item_name,
		"qty": 0,
		"revenue": 0,
	})
	entry["name"] = item_name
	entry["qty"] = int(entry.get("qty", 0)) + qty
	entry["revenue"] = int(entry.get("revenue", 0)) + revenue
	daily_sold_items[item_id] = entry
	transaction_completed.emit("sell", item_id, qty, revenue)


func record_purchase(item_id: String, item_name: String, qty: int, cost: int) -> bool:
	if qty <= 0 or cost < 0:
		return false
	if not spend_money(cost):
		return false
	var entry: Dictionary = daily_bought_items.get(item_id, {
		"name": item_name,
		"qty": 0,
		"cost": 0,
	})
	entry["name"] = item_name
	entry["qty"] = int(entry.get("qty", 0)) + qty
	entry["cost"] = int(entry.get("cost", 0)) + cost
	daily_bought_items[item_id] = entry
	transaction_completed.emit("buy", item_id, qty, cost)
	return true


func record_harvest(item_id: String, item_name: String, qty: int) -> void:
	if qty <= 0 or item_id.is_empty():
		return
	total_crops_harvested += qty
	var entry: Dictionary = daily_harvested_items.get(item_id, {
		"name": item_name,
		"qty": 0,
	})
	entry["name"] = item_name
	entry["qty"] = int(entry.get("qty", 0)) + qty
	daily_harvested_items[item_id] = entry


func _on_tanaman_dipanen(_coords: Vector2i, item_id: String, amount: int) -> void:
	var item_name: String = String(_inventory.call("get_item_name", item_id)) if (_inventory and _inventory.has_method("get_item_name")) else item_id
	record_harvest(item_id, item_name, amount)


func get_daily_summary(completed_day: int, completed_day_name: String) -> Dictionary:
	return {
		"day_number": completed_day,
		"day_name": completed_day_name,
		"earnings": daily_earnings,
		"spent": daily_spent,
		"net_profit": daily_earnings - daily_spent,
		"balance": money,
		"sold_items": daily_sold_items.duplicate(true),
		"bought_items": daily_bought_items.duplicate(true),
		"harvested_items": daily_harvested_items.duplicate(true),
	}


func reset_daily_stats() -> void:
	daily_earnings = 0
	daily_spent = 0
	daily_sold_items.clear()
	daily_bought_items.clear()
	daily_harvested_items.clear()


func serialize() -> Dictionary:
	return {
		"money": money,
		"total_earned": total_earned,
		"total_spent": total_spent,
		"total_crops_sold": total_crops_sold,
		"total_crops_harvested": total_crops_harvested,
		"daily_earnings": daily_earnings,
		"daily_spent": daily_spent,
		"daily_sold_items": daily_sold_items.duplicate(true),
		"daily_bought_items": daily_bought_items.duplicate(true),
		"daily_harvested_items": daily_harvested_items.duplicate(true),
	}


func deserialize(data: Dictionary) -> void:
	if data.is_empty():
		return
	money = maxi(0, int(data.get("money", starting_money)))
	total_earned = maxi(0, int(data.get("total_earned", 0)))
	total_spent = maxi(0, int(data.get("total_spent", 0)))
	total_crops_sold = maxi(0, int(data.get("total_crops_sold", 0)))
	total_crops_harvested = maxi(0, int(data.get("total_crops_harvested", 0)))
	daily_earnings = maxi(0, int(data.get("daily_earnings", 0)))
	daily_spent = maxi(0, int(data.get("daily_spent", 0)))

	daily_sold_items = _sanitize_dict_entries(data.get("daily_sold_items", {}))
	daily_bought_items = _sanitize_dict_entries(data.get("daily_bought_items", {}))
	daily_harvested_items = _sanitize_dict_entries(data.get("daily_harvested_items", {}))

	money_changed.emit(money, 0)


func _sanitize_dict_entries(raw: Variant) -> Dictionary:
	var out: Dictionary = {}
	if not (raw is Dictionary):
		return out
	for k in raw.keys():
		if raw[k] is Dictionary:
			out[String(k)] = (raw[k] as Dictionary).duplicate(true)
	return out
