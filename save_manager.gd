extends Node
class_name SaveManager

## Sistem Save & Load Kampungku (JSON ke user://kampungku_save.json):
## - Menyimpan & memuat: Ekonomi (Rp & statistik harian), Tas/Hotbar, Ladang & tanaman,
##   Waktu & Cuaca, Posisi aman pemain, dan Preferensi Audio (BGM/SFX).
## - Auto-save saat tidur di kasur, pergantian tengah malam, dan saat aplikasi di-pause (Android!).
## - Mendukung tombol Simpan manual & shortcut F5 di desktop.

const SAVE_PATH: String = "user://kampungku_save.json"
const SAVE_TMP_PATH: String = "user://kampungku_save.tmp"
const SAVE_VERSION: int = 1

@export var autoload_on_start: bool = true
@export var economy_path: NodePath = ^"../EconomyManager"
@export var inventory_path: NodePath = ^"../InventoryData"
@export var ladang_path: NodePath = ^"../Ladang"
@export var time_weather_path: NodePath = ^"../TimeWeatherManager"
@export var interior_manager_path: NodePath = ^"../InteriorManager"
@export var sfx_path: NodePath = ^"../SfxManager"
@export var petani_path: NodePath = ^"../DuniaKampung/petani"

var _economy: Node = null
var _inventory: Node = null
var _ladang: Node = null
var _time_weather: Node = null
var _interior_mgr: Node = null
var _sfx: Node = null
var _petani: CharacterBody2D = null

signal game_saved(reason: String, success: bool)
signal game_loaded(success: bool)


func _ready() -> void:
	_resolve_nodes()
	if _time_weather and _time_weather.has_signal("midnight_rollover"):
		if not _time_weather.is_connected("midnight_rollover", _on_midnight_rollover):
			_time_weather.connect("midnight_rollover", _on_midnight_rollover)

	if autoload_on_start:
		call_deferred("_deferred_autoload")


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST:
		save_game("app_pause")


func _resolve_nodes() -> void:
	var parent := get_parent()
	_economy = get_node_or_null(economy_path)
	_inventory = get_node_or_null(inventory_path)
	_ladang = get_node_or_null(ladang_path)
	_time_weather = get_node_or_null(time_weather_path)
	_interior_mgr = get_node_or_null(interior_manager_path)
	_sfx = get_node_or_null(sfx_path)
	_petani = get_node_or_null(petani_path) as CharacterBody2D

	if parent:
		if not _economy:
			_economy = parent.get_node_or_null("EconomyManager")
		if not _inventory:
			_inventory = parent.get_node_or_null("InventoryData")
		if not _ladang:
			_ladang = parent.get_node_or_null("Ladang")
		if not _time_weather:
			_time_weather = parent.get_node_or_null("TimeWeatherManager")
		if not _interior_mgr:
			_interior_mgr = parent.get_node_or_null("InteriorManager")
		if not _sfx:
			_sfx = parent.get_node_or_null("SfxManager")
		if not _petani:
			var dunia := parent.get_node_or_null("DuniaKampung")
			if dunia:
				_petani = dunia.get_node_or_null("petani") as CharacterBody2D


func _deferred_autoload() -> void:
	if has_save_file():
		load_game()


func _on_midnight_rollover(_completed_day: int, _completed_day_name: String, _new_day: int) -> void:
	if _economy and _economy.has_method("reset_daily_stats"):
		_economy.call("reset_daily_stats")
	save_game("midnight")


func has_save_file() -> bool:
	return FileAccess.file_exists(SAVE_PATH)


func build_save_payload() -> Dictionary:
	_resolve_nodes()
	var safe_pos := Vector2(576.0, 336.0)
	var safe_facing := Vector2.DOWN
	if _interior_mgr and _interior_mgr.has_method("get_safe_exterior_position"):
		safe_pos = _interior_mgr.call("get_safe_exterior_position")
		safe_facing = _interior_mgr.call("get_safe_exterior_facing")
	elif _petani:
		safe_pos = _petani.global_position
		var f = _petani.get("facing_direction")
		if f is Vector2 and f.length_squared() > 0.01:
			safe_facing = f

	return {
		"version": SAVE_VERSION,
		"saved_at_unix": int(Time.get_unix_time_from_system()),
		"economy": _economy.call("serialize") if (_economy and _economy.has_method("serialize")) else {},
		"inventory": _inventory.call("serialize") if (_inventory and _inventory.has_method("serialize")) else {},
		"land_expansion": _ladang.call("serialize_expansion") if (_ladang and _ladang.has_method("serialize_expansion")) else {},
		"ladang": _ladang.call("serialize") if (_ladang and _ladang.has_method("serialize")) else [],
		"time_weather": _time_weather.call("serialize") if (_time_weather and _time_weather.has_method("serialize")) else {},
		"player": {
			"x": safe_pos.x,
			"y": safe_pos.y,
			"facing_x": safe_facing.x,
			"facing_y": safe_facing.y,
		},
		"audio": {
			"is_muted": _sfx.get("is_muted") == true if _sfx else false,
			"is_bgm_muted": _sfx.get("is_bgm_muted") == true if _sfx else false,
		},
	}


func save_game(reason: String = "manual") -> bool:
	var payload := build_save_payload()
	var json_str := JSON.stringify(payload, "\t")
	if json_str.is_empty():
		game_saved.emit(reason, false)
		return false

	# Tulis ke file sementara lalu ganti secara atomik (fallback langsung jika rename gagal)
	var written := false
	var tmp := FileAccess.open(SAVE_TMP_PATH, FileAccess.WRITE)
	if tmp:
		tmp.store_string(json_str)
		tmp.close()
		var abs_tmp := ProjectSettings.globalize_path(SAVE_TMP_PATH)
		var abs_dst := ProjectSettings.globalize_path(SAVE_PATH)
		var err := DirAccess.rename_absolute(abs_tmp, abs_dst)
		if err == OK:
			written = true

	if not written:
		var direct := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
		if direct:
			direct.store_string(json_str)
			direct.close()
			written = true

	if written and reason == "manual" and _sfx and _sfx.has_method("play"):
		_sfx.call("play", "save_chime", -3.5, 0.03)

	game_saved.emit(reason, written)
	return written


func load_game() -> bool:
	if not has_save_file():
		game_loaded.emit(false)
		return false

	var file := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if not file:
		push_warning("SaveManager: Gagal membuka file simpanan '%s'." % SAVE_PATH)
		game_loaded.emit(false)
		return false

	var content := file.get_as_text()
	file.close()

	var parsed = JSON.parse_string(content)
	if not (parsed is Dictionary):
		push_warning("SaveManager: Format file simpanan tidak valid.")
		game_loaded.emit(false)
		return false

	var data: Dictionary = parsed
	if int(data.get("version", 0)) <= 0:
		game_loaded.emit(false)
		return false

	_resolve_nodes()

	# 1. Inventaris & Ekonomi
	if _inventory and _inventory.has_method("deserialize") and data.get("inventory") is Dictionary:
		_inventory.call("deserialize", data["inventory"])
	if _economy and _economy.has_method("deserialize") and data.get("economy") is Dictionary:
		_economy.call("deserialize", data["economy"])

	# 2. Perluasan Lahan, Petak Ladang, & Tanaman
	if _ladang and _ladang.has_method("deserialize_expansion") and data.get("land_expansion") is Dictionary:
		_ladang.call("deserialize_expansion", data["land_expansion"])
	if _ladang and _ladang.has_method("deserialize") and data.get("ladang") is Array:
		_ladang.call("deserialize", data["ladang"])

	# 3. Waktu & Cuaca
	if _time_weather and _time_weather.has_method("deserialize") and data.get("time_weather") is Dictionary:
		_time_weather.call("deserialize", data["time_weather"])

	# 4. Posisi Petani (hanya saat berada di eksterior)
	var in_int := _interior_mgr != null and _interior_mgr.get("is_in_interior") == true
	if _petani and not in_int:
		var p_data = data.get("player", null)
		if p_data is Dictionary:
			var px := float(p_data.get("x", 576.0))
			var py := float(p_data.get("y", 336.0))
			var fx := float(p_data.get("facing_x", 0.0))
			var fy := float(p_data.get("facing_y", 1.0))
			_petani.global_position = Vector2(px, py)
			var fvec := Vector2(fx, fy)
			if fvec.length_squared() > 0.01:
				_petani.set("facing_direction", fvec.normalized())
			var cam := _petani.get_node_or_null("Camera2D") as Camera2D
			if cam:
				cam.reset_smoothing()

	# 5. Preferensi Audio
	if _sfx and data.get("audio") is Dictionary:
		var a_data: Dictionary = data["audio"]
		if _sfx.has_method("set_muted"):
			_sfx.call("set_muted", bool(a_data.get("is_muted", false)))
		if _sfx.has_method("set_bgm_muted"):
			_sfx.call("set_bgm_muted", bool(a_data.get("is_bgm_muted", false)))

	game_loaded.emit(true)
	return true


func delete_save() -> bool:
	if not has_save_file():
		return true
	var abs_dst := ProjectSettings.globalize_path(SAVE_PATH)
	return DirAccess.remove_absolute(abs_dst) == OK
