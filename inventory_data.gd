extends Node
class_name InventoryData

const HOTBAR_SIZE: int = 6
const STORAGE_SIZE: int = 12
const TOTAL_SLOTS: int = HOTBAR_SIZE + STORAGE_SIZE
const MAX_STACK: int = 99

const ITEM_DEFS: Dictionary = {
	"cangkul": {
		"name": "Cangkul",
		"type": "tool",
		"stackable": false,
		"icon": "res://sprites/item/icon_cangkul.png",
		"desc": "Menggemburkan tanah di Area Ladang sebelum ditanami."
	},
	"gembor": {
		"name": "Gembor Air",
		"type": "tool",
		"stackable": false,
		"icon": "res://sprites/item/icon_gembor.png",
		"desc": "Menyiram petak ladang agar tanaman tumbuh 2x lebih cepat!"
	},
	"benih_padi": {
		"name": "Benih Padi",
		"type": "seed",
		"crop_id": "padi",
		"stackable": true,
		"icon": "res://sprites/item/icon_benih_padi.png",
		"desc": "Tanam di tanah cangkul. Cepat tumbuh & menghasilkan Padi emas."
	},
	"benih_cabai": {
		"name": "Benih Cabai",
		"type": "seed",
		"crop_id": "cabai",
		"stackable": true,
		"icon": "res://sprites/item/icon_benih_cabai.png",
		"desc": "Tanam di tanah cangkul. Panen Cabai Merah pedas khas desa!"
	},
	"benih_jagung": {
		"name": "Benih Jagung",
		"type": "seed",
		"crop_id": "jagung",
		"stackable": true,
		"icon": "res://sprites/item/icon_benih_jagung.png",
		"desc": "Tanam di tanah cangkul. Menghasilkan tongkol Jagung manis."
	},
	"panen_padi": {
		"name": "Padi",
		"type": "crop",
		"stackable": true,
		"icon": "res://sprites/item/icon_panen_padi.png",
		"desc": "Hasil panen padi segar dari ladang kampung."
	},
	"panen_cabai": {
		"name": "Cabai Merah",
		"type": "crop",
		"stackable": true,
		"icon": "res://sprites/item/icon_panen_cabai.png",
		"desc": "Cabai merah segar hasil kebun sendiri."
	},
	"panen_jagung": {
		"name": "Jagung",
		"type": "crop",
		"stackable": true,
		"icon": "res://sprites/item/icon_panen_jagung.png",
		"desc": "Jagung manis kuning keemasan siap jual atau dimasak."
	},
}

# Array of Dictionary: {} jika kosong, atau { "id": String, "count": int }
var slots: Array[Dictionary] = []
var selected_slot: int = 0
var _icon_cache: Dictionary = {}

signal inventory_changed()
signal selected_slot_changed(slot_index: int)
signal item_added(item_id: String, amount: int)


func _ready() -> void:
	if slots.is_empty():
		_init_default_loadout()


func _init_default_loadout() -> void:
	slots.clear()
	for i in range(TOTAL_SLOTS):
		slots.append({})

	# Loadout awal petani: alat & 3 macam benih lokal siap pakai!
	slots[0] = { "id": "cangkul", "count": 1 }
	slots[1] = { "id": "gembor", "count": 1 }
	slots[2] = { "id": "benih_padi", "count": 8 }
	slots[3] = { "id": "benih_cabai", "count": 6 }
	slots[4] = { "id": "benih_jagung", "count": 6 }
	selected_slot = 0
	inventory_changed.emit()
	selected_slot_changed.emit(selected_slot)


func get_item_def(item_id: String) -> Dictionary:
	return ITEM_DEFS.get(item_id, {})


func get_item_icon(item_id: String) -> Texture2D:
	if item_id.is_empty():
		return null
	if _icon_cache.has(item_id):
		return _icon_cache[item_id]
	var def := get_item_def(item_id)
	var icon_path: String = def.get("icon", "")
	if icon_path.is_empty():
		return null
	var tex := load(icon_path) as Texture2D
	if tex:
		_icon_cache[item_id] = tex
	return tex


func select_slot(slot_idx: int) -> void:
	var clamped := clampi(slot_idx, 0, HOTBAR_SIZE - 1)
	if selected_slot != clamped:
		selected_slot = clamped
		selected_slot_changed.emit(selected_slot)


func get_slot(slot_idx: int) -> Dictionary:
	if slot_idx < 0 or slot_idx >= slots.size():
		return {}
	return slots[slot_idx]


func get_selected_item() -> Dictionary:
	return get_slot(selected_slot)


func get_selected_item_id() -> String:
	return get_selected_item().get("id", "")


func add_item(item_id: String, amount: int = 1) -> int:
	if amount <= 0 or not ITEM_DEFS.has(item_id):
		return 0

	var def := get_item_def(item_id)
	var stackable: bool = def.get("stackable", true)
	var remaining := amount

	# 1. Tumpuk ke slot yang sudah punya item sama (prioritas hotbar lalu kotak penyimpanan)
	if stackable:
		for i in range(slots.size()):
			if remaining <= 0:
				break
			if slots[i].get("id", "") == item_id:
				var cur: int = slots[i].get("count", 0)
				var space := MAX_STACK - cur
				if space > 0:
					var to_add := mini(space, remaining)
					slots[i]["count"] = cur + to_add
					remaining -= to_add

	# 2. Isi slot kosong yang tersedia
	for i in range(slots.size()):
		if remaining <= 0:
			break
		if slots[i].is_empty():
			var to_add := mini(MAX_STACK, remaining) if stackable else 1
			slots[i] = { "id": item_id, "count": to_add }
			remaining -= to_add

	var added := amount - remaining
	if added > 0:
		inventory_changed.emit()
		item_added.emit(item_id, added)
	return added


func consume_from_slot(slot_idx: int, amount: int = 1) -> bool:
	if slot_idx < 0 or slot_idx >= slots.size() or amount <= 0:
		return false
	if slots[slot_idx].is_empty():
		return false
	var cur: int = slots[slot_idx].get("count", 0)
	if cur < amount:
		return false
	var left := cur - amount
	if left <= 0:
		slots[slot_idx] = {}
	else:
		slots[slot_idx]["count"] = left
	inventory_changed.emit()
	return true


func swap_or_merge_slots(from_idx: int, to_idx: int) -> bool:
	if from_idx == to_idx:
		return false
	if from_idx < 0 or from_idx >= slots.size() or to_idx < 0 or to_idx >= slots.size():
		return false

	var a: Dictionary = slots[from_idx]
	var b: Dictionary = slots[to_idx]
	if a.is_empty() and b.is_empty():
		return false

	# Gabungkan stack jika item sama dan stackable
	if not a.is_empty() and not b.is_empty() and a.get("id", "") == b.get("id", ""):
		var def := get_item_def(a.get("id", ""))
		if def.get("stackable", true):
			var total: int = int(a.get("count", 0)) + int(b.get("count", 0))
			if total <= MAX_STACK:
				slots[to_idx]["count"] = total
				slots[from_idx] = {}
			else:
				slots[to_idx]["count"] = MAX_STACK
				slots[from_idx]["count"] = total - MAX_STACK
			inventory_changed.emit()
			return true

	# Tukar posisi kedua slot
	var temp := a.duplicate()
	slots[from_idx] = b.duplicate()
	slots[to_idx] = temp
	inventory_changed.emit()
	return true


func get_total_count(item_id: String) -> int:
	var total := 0
	for s in slots:
		if s.get("id", "") == item_id:
			total += int(s.get("count", 0))
	return total
