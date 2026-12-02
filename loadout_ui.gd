extends CanvasLayer
class_name LoadoutUI

@export var inventory_node: NodePath = ^"../InventoryData"
@export var sfx_node: NodePath = ^"../SfxManager"

const TEX_SLOT_BG: Texture2D = preload("res://sprites/ui/slot_bg.png")
const TEX_SLOT_SEL: Texture2D = preload("res://sprites/ui/slot_selected.png")
const TEX_PANEL_TAS: Texture2D = preload("res://sprites/ui/panel_tas.png")
const TEX_ICON_TAS: Texture2D = preload("res://sprites/ui/icon_tas.png")

const SLOT_PX: Vector2 = Vector2(64, 64)

var inventory: InventoryData
var sfx: SfxManager

var is_storage_open: bool = false
var _moving_slot_idx: int = -1

var _root_control: Control
var _hotbar_panel: NinePatchRect
var _storage_panel: NinePatchRect
var _active_name_label: Label
var _tooltip_label: Label
var _btn_mute: Button
var _btn_bgm: Button
var _btn_bag: TextureButton
var _slot_buttons: Array[Dictionary] = [] # { "bg": TextureRect, "icon": TextureRect, "count": Label, "key": Label, "btn": Button }


func _ready() -> void:
	layer = 10
	inventory = get_node_or_null(inventory_node) as InventoryData
	sfx = get_node_or_null(sfx_node) as SfxManager
	if not inventory and get_parent():
		inventory = get_parent().get_node_or_null("InventoryData") as InventoryData
	if not sfx and get_parent():
		sfx = get_parent().get_node_or_null("SfxManager") as SfxManager

	_build_ui()

	if inventory:
		inventory.inventory_changed.connect(_refresh_all_slots)
		inventory.selected_slot_changed.connect(_on_selected_slot_changed)
	if sfx:
		sfx.mute_changed.connect(_on_mute_changed)
		sfx.bgm_mute_changed.connect(_on_bgm_mute_changed)

	_refresh_all_slots()


func _build_ui() -> void:
	_root_control = Control.new()
	_root_control.name = "LoadoutRoot"
	_root_control.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root_control.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root_control)

	# --- 1. LABEL NAMA ITEM AKTIF DI ATAS HOTBAR ---
	_active_name_label = Label.new()
	_active_name_label.name = "ActiveItemLabel"
	_active_name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_active_name_label.anchor_left = 0.5
	_active_name_label.anchor_right = 0.5
	_active_name_label.anchor_top = 1.0
	_active_name_label.anchor_bottom = 1.0
	_active_name_label.offset_left = -180.0
	_active_name_label.offset_right = 180.0
	_active_name_label.offset_top = -124.0
	_active_name_label.offset_bottom = -98.0
	_active_name_label.add_theme_font_size_override("font_size", 12)
	_active_name_label.add_theme_color_override("font_color", Color(1.0, 0.96, 0.84, 1.0))
	_active_name_label.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.11, 1.0))
	_active_name_label.add_theme_constant_override("outline_size", 3)
	_active_name_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root_control.add_child(_active_name_label)

	# --- 2. HOTBAR BAWAH (6 SLOT LOADOUT + TOMBOL TAS + MUTE) ---
	_hotbar_panel = NinePatchRect.new()
	_hotbar_panel.name = "HotbarPanel"
	_hotbar_panel.texture = TEX_PANEL_TAS
	_hotbar_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_hotbar_panel.patch_margin_left = 16
	_hotbar_panel.patch_margin_top = 16
	_hotbar_panel.patch_margin_right = 16
	_hotbar_panel.patch_margin_bottom = 16
	_hotbar_panel.anchor_left = 0.5
	_hotbar_panel.anchor_right = 0.5
	_hotbar_panel.anchor_top = 1.0
	_hotbar_panel.anchor_bottom = 1.0
	_hotbar_panel.offset_left = -268.0
	_hotbar_panel.offset_right = 268.0
	_hotbar_panel.offset_top = -94.0
	_hotbar_panel.offset_bottom = -12.0
	_hotbar_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	_root_control.add_child(_hotbar_panel)

	var hotbar_row := HBoxContainer.new()
	hotbar_row.name = "HotbarRow"
	hotbar_row.set_anchors_preset(Control.PRESET_FULL_RECT)
	hotbar_row.offset_left = 12.0
	hotbar_row.offset_right = -12.0
	hotbar_row.offset_top = 9.0
	hotbar_row.offset_bottom = -9.0
	hotbar_row.alignment = BoxContainer.ALIGNMENT_CENTER
	hotbar_row.add_theme_constant_override("separation", 6)
	_hotbar_panel.add_child(hotbar_row)

	for i in range(InventoryData.HOTBAR_SIZE):
		var slot_ui := _create_slot_control(i, str(i + 1))
		hotbar_row.add_child(slot_ui["container"])

	# Pembatas kecil sebelum tombol Tas
	var spacer := Control.new()
	spacer.custom_minimum_size = Vector2(6, 1)
	hotbar_row.add_child(spacer)

	# Tombol Buka/Tutup Kotak Loadout (Tas Penyimpanan 12 slot)
	var bag_holder := PanelContainer.new()
	bag_holder.custom_minimum_size = SLOT_PX
	bag_holder.mouse_filter = Control.MOUSE_FILTER_STOP
	var bag_style := StyleBoxEmpty.new()
	bag_holder.add_theme_stylebox_override("panel", bag_style)
	hotbar_row.add_child(bag_holder)

	var bag_bg := TextureRect.new()
	bag_bg.texture = TEX_SLOT_BG
	bag_bg.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	bag_bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bag_bg.stretch_mode = TextureRect.STRETCH_SCALE
	bag_bg.modulate = Color(0.95, 0.85, 0.72)
	bag_bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bag_holder.add_child(bag_bg)

	_btn_bag = TextureButton.new()
	_btn_bag.name = "BtnTasLoadout"
	_btn_bag.texture_normal = TEX_ICON_TAS
	_btn_bag.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_btn_bag.ignore_texture_size = true
	_btn_bag.stretch_mode = TextureButton.STRETCH_KEEP_ASPECT_CENTERED
	_btn_bag.set_anchors_preset(Control.PRESET_FULL_RECT)
	_btn_bag.offset_left = 8.0
	_btn_bag.offset_right = -8.0
	_btn_bag.offset_top = 8.0
	_btn_bag.offset_bottom = -8.0
	_btn_bag.tooltip_text = "Buka Kotak Loadout / Tas Penyimpanan (I / Tab)"
	_btn_bag.pressed.connect(toggle_storage_panel)
	bag_holder.add_child(_btn_bag)

	var bag_lbl := Label.new()
	bag_lbl.text = "TAS"
	bag_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bag_lbl.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bag_lbl.offset_top = -17.0
	bag_lbl.add_theme_font_size_override("font_size", 12)
	bag_lbl.add_theme_color_override("font_color", Color(1.0, 0.96, 0.82))
	bag_lbl.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.11))
	bag_lbl.add_theme_constant_override("outline_size", 2)
	bag_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bag_holder.add_child(bag_lbl)

	# --- 3. TOMBOL MUTE BGM & SFX RINGKAS DI POJOK KANAN ATAS ---
	_btn_bgm = Button.new()
	_btn_bgm.name = "BtnMuteBgm"
	_btn_bgm.text = "BGM: ON"
	_btn_bgm.anchor_left = 1.0
	_btn_bgm.anchor_right = 1.0
	_btn_bgm.anchor_top = 0.0
	_btn_bgm.anchor_bottom = 0.0
	_btn_bgm.offset_left = -224.0
	_btn_bgm.offset_right = -120.0
	_btn_bgm.offset_top = 14.0
	_btn_bgm.offset_bottom = 48.0
	_btn_bgm.focus_mode = Control.FOCUS_NONE
	_btn_bgm.add_theme_font_size_override("font_size", 12)
	_btn_bgm.pressed.connect(_on_bgm_button_pressed)
	_root_control.add_child(_btn_bgm)

	_btn_mute = Button.new()
	_btn_mute.name = "BtnMuteSfx"
	_btn_mute.text = "SFX: ON"
	_btn_mute.anchor_left = 1.0
	_btn_mute.anchor_right = 1.0
	_btn_mute.anchor_top = 0.0
	_btn_mute.anchor_bottom = 0.0
	_btn_mute.offset_left = -112.0
	_btn_mute.offset_right = -14.0
	_btn_mute.offset_top = 14.0
	_btn_mute.offset_bottom = 48.0
	_btn_mute.focus_mode = Control.FOCUS_NONE
	_btn_mute.add_theme_font_size_override("font_size", 12)
	_btn_mute.pressed.connect(_on_mute_button_pressed)
	_root_control.add_child(_btn_mute)

	# --- 4. KOTAK PENYIMPANAN / LOADOUT PANEL (12 SLOT 4x3) ---
	_storage_panel = NinePatchRect.new()
	_storage_panel.name = "KotakLoadoutPanel"
	_storage_panel.texture = TEX_PANEL_TAS
	_storage_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_storage_panel.patch_margin_left = 20
	_storage_panel.patch_margin_top = 20
	_storage_panel.patch_margin_right = 20
	_storage_panel.patch_margin_bottom = 20
	_storage_panel.anchor_left = 0.5
	_storage_panel.anchor_right = 0.5
	_storage_panel.anchor_top = 1.0
	_storage_panel.anchor_bottom = 1.0
	_storage_panel.offset_left = -196.0
	_storage_panel.offset_right = 196.0
	_storage_panel.offset_top = -426.0
	_storage_panel.offset_bottom = -132.0
	_storage_panel.visible = false
	_storage_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	_root_control.add_child(_storage_panel)

	var vbox := VBoxContainer.new()
	vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	vbox.offset_left = 18.0
	vbox.offset_right = -18.0
	vbox.offset_top = 14.0
	vbox.offset_bottom = -14.0
	vbox.add_theme_constant_override("separation", 8)
	_storage_panel.add_child(vbox)

	# Header judul + tombol tutup
	var header := HBoxContainer.new()
	vbox.add_child(header)

	var title := Label.new()
	title.text = "KOTAK LOADOUT & TAS"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size", 12)
	title.add_theme_color_override("font_color", Color(0.32, 0.16, 0.08))
	header.add_child(title)

	var btn_close := Button.new()
	btn_close.text = "X"
	btn_close.custom_minimum_size = Vector2(30, 26)
	btn_close.pressed.connect(toggle_storage_panel)
	header.add_child(btn_close)

	# Grid 4x3 (slot 6..17)
	var grid_center := CenterContainer.new()
	vbox.add_child(grid_center)

	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	grid_center.add_child(grid)

	for s in range(InventoryData.HOTBAR_SIZE, InventoryData.TOTAL_SLOTS):
		var slot_ui := _create_slot_control(s, "")
		grid.add_child(slot_ui["container"])

	# Info tooltip / petunjuk tukar barang
	_tooltip_label = Label.new()
	_tooltip_label.text = "Tap 2 slot (Tas / Hotbar) untuk memindahkan barang."
	_tooltip_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tooltip_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tooltip_label.add_theme_font_size_override("font_size", 12)
	_tooltip_label.add_theme_color_override("font_color", Color(0.28, 0.16, 0.09))
	vbox.add_child(_tooltip_label)


func _create_slot_control(slot_idx: int, key_hint: String) -> Dictionary:
	var holder := Control.new()
	holder.custom_minimum_size = SLOT_PX
	holder.mouse_filter = Control.MOUSE_FILTER_STOP

	var bg := TextureRect.new()
	bg.texture = TEX_SLOT_BG
	bg.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(bg)

	var icon := TextureRect.new()
	icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.set_anchors_preset(Control.PRESET_FULL_RECT)
	icon.offset_left = 8.0
	icon.offset_right = -8.0
	icon.offset_top = 8.0
	icon.offset_bottom = -8.0
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(icon)

	var key_lbl := Label.new()
	key_lbl.text = key_hint
	key_lbl.offset_left = 6.0
	key_lbl.offset_top = 3.0
	key_lbl.add_theme_font_size_override("font_size", 12)
	key_lbl.add_theme_color_override("font_color", Color(0.42, 0.25, 0.14, 0.9))
	key_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(key_lbl)

	var count_lbl := Label.new()
	count_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	count_lbl.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	count_lbl.set_anchors_preset(Control.PRESET_FULL_RECT)
	count_lbl.offset_right = -6.0
	count_lbl.offset_bottom = -3.0
	count_lbl.add_theme_font_size_override("font_size", 12)
	count_lbl.add_theme_color_override("font_color", Color.WHITE)
	count_lbl.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.11))
	count_lbl.add_theme_constant_override("outline_size", 3)
	count_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(count_lbl)

	var btn := Button.new()
	btn.flat = true
	btn.set_anchors_preset(Control.PRESET_FULL_RECT)
	btn.focus_mode = Control.FOCUS_NONE
	btn.mouse_filter = Control.MOUSE_FILTER_STOP
	btn.pressed.connect(_on_slot_pressed.bind(slot_idx))
	holder.add_child(btn)

	var entry := {
		"container": holder,
		"bg": bg,
		"icon": icon,
		"count": count_lbl,
		"key": key_lbl,
		"btn": btn,
	}
	if slot_idx >= _slot_buttons.size():
		_slot_buttons.resize(slot_idx + 1)
	_slot_buttons[slot_idx] = entry
	return entry


func _on_slot_pressed(slot_idx: int) -> void:
	if not inventory:
		return

	if is_storage_open:
		# Mode Kotak Loadout terbuka -> tap slot A lalu tap slot B untuk tukar/pindah/gabung!
		if _moving_slot_idx == -1:
			var slot_data := inventory.get_slot(slot_idx)
			if not slot_data.is_empty():
				_moving_slot_idx = slot_idx
				var def := inventory.get_item_def(slot_data.get("id", ""))
				_tooltip_label.text = "%s: %s (Tap slot tujuan)" % [def.get("name", ""), def.get("desc", "")]
				if sfx:
					sfx.play("ui_click", -3.0, 0.04)
			elif slot_idx < InventoryData.HOTBAR_SIZE:
				inventory.select_slot(slot_idx)
				if sfx:
					sfx.play("ui_click", -4.0, 0.04)
		else:
			if _moving_slot_idx == slot_idx:
				_moving_slot_idx = -1
				_tooltip_label.text = "Tap 2 slot (Tas / Hotbar) untuk memindahkan barang."
			else:
				inventory.swap_or_merge_slots(_moving_slot_idx, slot_idx)
				_moving_slot_idx = -1
				_tooltip_label.text = "Barang dipindahkan!"
				if sfx:
					sfx.play("ui_click", -2.0, 0.06)
		_refresh_all_slots()
	else:
		# Mode Normal -> langsung pilih slot Hotbar aktif
		if slot_idx < InventoryData.HOTBAR_SIZE:
			inventory.select_slot(slot_idx)
			if sfx:
				sfx.play("ui_click", -3.0, 0.05)


func toggle_storage_panel() -> void:
	is_storage_open = not is_storage_open
	_moving_slot_idx = -1
	if _storage_panel:
		_storage_panel.visible = is_storage_open
	if _tooltip_label and is_storage_open:
		_tooltip_label.text = "Tap 2 slot (Tas / Hotbar) untuk memindahkan barang."
	if sfx:
		sfx.play("ui_open", -3.0, 0.04)
	_refresh_all_slots()


func _on_selected_slot_changed(_slot_idx: int) -> void:
	_refresh_all_slots()


func _on_mute_button_pressed() -> void:
	if sfx:
		sfx.toggle_mute()
		if not sfx.is_muted:
			sfx.play("ui_click", -3.0, 0.03)


func _on_mute_changed(muted: bool) -> void:
	if _btn_mute:
		_btn_mute.text = "SFX: OFF" if muted else "SFX: ON"


func _on_bgm_button_pressed() -> void:
	if sfx:
		sfx.toggle_bgm_mute()
		sfx.play("ui_click", -3.0, 0.03)


func _on_bgm_mute_changed(muted: bool) -> void:
	if _btn_bgm:
		_btn_bgm.text = "BGM: OFF" if muted else "BGM: ON"


func _refresh_all_slots() -> void:
	if not inventory:
		return

	for i in range(mini(_slot_buttons.size(), InventoryData.TOTAL_SLOTS)):
		var ui: Dictionary = _slot_buttons[i]
		if ui.is_empty():
			continue
		var slot_data := inventory.get_slot(i)
		var bg: TextureRect = ui["bg"]
		var icon: TextureRect = ui["icon"]
		var count_lbl: Label = ui["count"]

		var is_active_hotbar := (i == inventory.selected_slot)
		var is_moving := (i == _moving_slot_idx)

		if is_moving:
			bg.texture = TEX_SLOT_SEL
			bg.modulate = Color(0.65, 1.0, 1.0, 1.0)
		elif is_active_hotbar:
			bg.texture = TEX_SLOT_SEL
			bg.modulate = Color.WHITE
		else:
			bg.texture = TEX_SLOT_BG
			bg.modulate = Color.WHITE

		if slot_data.is_empty():
			icon.texture = null
			count_lbl.text = ""
		else:
			var item_id: String = slot_data.get("id", "")
			var cnt: int = int(slot_data.get("count", 0))
			icon.texture = inventory.get_item_icon(item_id)
			var def := inventory.get_item_def(item_id)
			count_lbl.text = str(cnt) if (def.get("stackable", true) and cnt > 0) else ""

	# Perbarui label item aktif di atas hotbar
	if _active_name_label:
		var sel := inventory.get_selected_item()
		if sel.is_empty():
			_active_name_label.text = "Tangan Kosong (Tap tanaman matang untuk panen)"
		else:
			var def := inventory.get_item_def(sel.get("id", ""))
			var cnt: int = int(sel.get("count", 0))
			if def.get("stackable", true):
				_active_name_label.text = "%s (%d)" % [def.get("name", ""), cnt]
			else:
				_active_name_label.text = def.get("name", "")


func is_point_over_ui(screen_pos: Vector2) -> bool:
	if _hotbar_panel and _hotbar_panel.visible and _hotbar_panel.get_global_rect().has_point(screen_pos):
		return true
	if _storage_panel and _storage_panel.visible and _storage_panel.get_global_rect().has_point(screen_pos):
		return true
	if _btn_mute and _btn_mute.visible and _btn_mute.get_global_rect().has_point(screen_pos):
		return true
	if _btn_bgm and _btn_bgm.visible and _btn_bgm.get_global_rect().has_point(screen_pos):
		return true
	return false
