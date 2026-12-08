extends CanvasLayer
class_name LoadoutUI

@export var inventory_node: NodePath = ^"../InventoryData"
@export var sfx_node: NodePath = ^"../SfxManager"
@export var economy_node: NodePath = ^"../EconomyManager"
@export var save_manager_node: NodePath = ^"../SaveManager"

const TEX_SLOT_BG: Texture2D = preload("res://sprites/ui/slot_bg.png")
const TEX_SLOT_SEL: Texture2D = preload("res://sprites/ui/slot_selected.png")
const TEX_PANEL_TAS: Texture2D = preload("res://sprites/ui/panel_tas.png")
const TEX_ICON_TAS: Texture2D = preload("res://sprites/ui/icon_tas.png")
const PATH_ICON_KOIN: String = "res://sprites/ui/icon_koin.png"

const SLOT_PX: Vector2 = Vector2(64, 64)

var inventory: InventoryData
var sfx: SfxManager
var economy: Node
var save_manager: Node

var is_storage_open: bool = false
var _moving_slot_idx: int = -1

var _root_control: Control
var _hotbar_panel: NinePatchRect
var _storage_panel: NinePatchRect
var _money_panel: NinePatchRect
var _money_label: Label
var _save_toast_panel: PanelContainer
var _save_toast_label: Label
var _save_toast_tween: Tween
var _active_name_label: Label
var _tooltip_label: Label
var _btn_save: Button
var _btn_mute: Button
var _btn_bgm: Button
var _btn_bag: TextureButton
var _slot_buttons: Array[Dictionary] = [] # { "bg": TextureRect, "icon": TextureRect, "count": Label, "key": Label, "btn": Button }


func _ready() -> void:
	layer = 10
	inventory = get_node_or_null(inventory_node) as InventoryData
	sfx = get_node_or_null(sfx_node) as SfxManager
	economy = get_node_or_null(economy_node)
	save_manager = get_node_or_null(save_manager_node)
	if get_parent():
		if not inventory:
			inventory = get_parent().get_node_or_null("InventoryData") as InventoryData
		if not sfx:
			sfx = get_parent().get_node_or_null("SfxManager") as SfxManager
		if not economy:
			economy = get_parent().get_node_or_null("EconomyManager")
		if not save_manager:
			save_manager = get_parent().get_node_or_null("SaveManager")

	_build_ui()

	if inventory:
		inventory.inventory_changed.connect(_refresh_all_slots)
		inventory.selected_slot_changed.connect(_on_selected_slot_changed)
	if sfx:
		sfx.mute_changed.connect(_on_mute_changed)
		sfx.bgm_mute_changed.connect(_on_bgm_mute_changed)
		_on_mute_changed(sfx.is_muted)
		_on_bgm_mute_changed(sfx.is_bgm_muted)
	if economy and economy.has_signal("money_changed"):
		economy.connect("money_changed", _on_money_changed)
		_update_money_display(int(economy.get("money")), 0)
	if save_manager:
		if save_manager.has_signal("game_saved"):
			save_manager.connect("game_saved", _on_game_saved)
		if save_manager.has_signal("game_loaded"):
			save_manager.connect("game_loaded", _on_game_loaded)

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
	_active_name_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_active_name_label.anchor_left = 0.5
	_active_name_label.anchor_right = 0.5
	_active_name_label.anchor_top = 1.0
	_active_name_label.anchor_bottom = 1.0
	_active_name_label.offset_left = -268.0
	_active_name_label.offset_right = 268.0
	_active_name_label.offset_top = -126.0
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
	_btn_bag.offset_top = 4.0
	_btn_bag.offset_bottom = -18.0
	_btn_bag.tooltip_text = "Buka Kotak Loadout / Tas Penyimpanan (I / Tab)"
	_btn_bag.pressed.connect(toggle_storage_panel)
	bag_holder.add_child(_btn_bag)

	var bag_lbl := Label.new()
	bag_lbl.text = "TAS"
	bag_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bag_lbl.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bag_lbl.offset_top = -17.0
	bag_lbl.offset_bottom = -2.0
	bag_lbl.add_theme_font_size_override("font_size", 12)
	bag_lbl.add_theme_color_override("font_color", Color(1.0, 0.96, 0.82))
	bag_lbl.add_theme_color_override("font_outline_color", Color(0.11, 0.08, 0.11))
	bag_lbl.add_theme_constant_override("outline_size", 2)
	bag_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bag_holder.add_child(bag_lbl)

	# --- 3. TOMBOL SIMPAN, BGM, SFX & PLAKAT SALDO RUPIAH DI POJOK KANAN ATAS ---
	_btn_save = Button.new()
	_btn_save.name = "BtnSaveGame"
	_btn_save.text = "SIMPAN"
	_btn_save.anchor_left = 1.0
	_btn_save.anchor_right = 1.0
	_btn_save.anchor_top = 0.0
	_btn_save.anchor_bottom = 0.0
	_btn_save.offset_left = -346.0
	_btn_save.offset_right = -250.0
	_btn_save.offset_top = 14.0
	_btn_save.offset_bottom = 48.0
	_btn_save.focus_mode = Control.FOCUS_NONE
	_btn_save.tooltip_text = "Simpan progres permainan (F5)"
	_btn_save.add_theme_font_size_override("font_size", 12)
	_btn_save.pressed.connect(_on_save_button_pressed)
	_root_control.add_child(_btn_save)

	_btn_bgm = Button.new()
	_btn_bgm.name = "BtnMuteBgm"
	_btn_bgm.text = "BGM: ON"
	_btn_bgm.anchor_left = 1.0
	_btn_bgm.anchor_right = 1.0
	_btn_bgm.anchor_top = 0.0
	_btn_bgm.anchor_bottom = 0.0
	_btn_bgm.offset_left = -242.0
	_btn_bgm.offset_right = -132.0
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
	_btn_mute.offset_left = -124.0
	_btn_mute.offset_right = -14.0
	_btn_mute.offset_top = 14.0
	_btn_mute.offset_bottom = 48.0
	_btn_mute.focus_mode = Control.FOCUS_NONE
	_btn_mute.add_theme_font_size_override("font_size", 12)
	_btn_mute.pressed.connect(_on_mute_button_pressed)
	_root_control.add_child(_btn_mute)

	# Plakat Saldo Uang (Rp) di bawah tombol BGM/SFX
	_money_panel = NinePatchRect.new()
	_money_panel.name = "MoneyPanel"
	_money_panel.texture = TEX_PANEL_TAS
	_money_panel.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	_money_panel.patch_margin_left = 14
	_money_panel.patch_margin_top = 12
	_money_panel.patch_margin_right = 14
	_money_panel.patch_margin_bottom = 12
	_money_panel.anchor_left = 1.0
	_money_panel.anchor_right = 1.0
	_money_panel.anchor_top = 0.0
	_money_panel.anchor_bottom = 0.0
	_money_panel.offset_left = -242.0
	_money_panel.offset_right = -14.0
	_money_panel.offset_top = 56.0
	_money_panel.offset_bottom = 104.0
	_money_panel.clip_contents = true
	_money_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	_root_control.add_child(_money_panel)

	var money_row := HBoxContainer.new()
	money_row.set_anchors_preset(Control.PRESET_FULL_RECT)
	money_row.offset_left = 12.0
	money_row.offset_right = -12.0
	money_row.offset_top = 6.0
	money_row.offset_bottom = -6.0
	money_row.add_theme_constant_override("separation", 8)
	money_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_money_panel.add_child(money_row)

	var coin_icon := TextureRect.new()
	coin_icon.texture = _load_texture_safe(PATH_ICON_KOIN)
	coin_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	coin_icon.custom_minimum_size = Vector2(28.0, 28.0)
	coin_icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	coin_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	coin_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	coin_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	money_row.add_child(coin_icon)

	_money_label = Label.new()
	_money_label.text = "Rp 15.000"
	_money_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_money_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_money_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_money_label.add_theme_font_size_override("font_size", 16)
	_money_label.add_theme_color_override("font_color", Color(1.0, 0.94, 0.50))
	_money_label.add_theme_color_override("font_outline_color", Color(0.18, 0.09, 0.04))
	_money_label.add_theme_constant_override("outline_size", 4)
	_money_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	money_row.add_child(_money_label)

	# Toast Notifikasi Simpan / Muat di kanan atas bawah saldo
	_save_toast_panel = PanelContainer.new()
	_save_toast_panel.name = "SaveToastPanel"
	_save_toast_panel.anchor_left = 1.0
	_save_toast_panel.anchor_right = 1.0
	_save_toast_panel.anchor_top = 0.0
	_save_toast_panel.anchor_bottom = 0.0
	_save_toast_panel.offset_left = -242.0
	_save_toast_panel.offset_right = -14.0
	_save_toast_panel.offset_top = 110.0
	_save_toast_panel.offset_bottom = 144.0
	_save_toast_panel.visible = false
	_save_toast_panel.modulate.a = 0.0
	_save_toast_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var toast_sb := StyleBoxFlat.new()
	toast_sb.bg_color = Color(0.14, 0.42, 0.20, 0.94)
	toast_sb.border_color = Color(0.95, 0.86, 0.48, 1.0)
	toast_sb.border_width_left = 2
	toast_sb.border_width_top = 2
	toast_sb.border_width_right = 2
	toast_sb.border_width_bottom = 2
	toast_sb.anti_aliasing = false
	toast_sb.content_margin_left = 8
	toast_sb.content_margin_right = 8
	toast_sb.content_margin_top = 4
	toast_sb.content_margin_bottom = 4
	_save_toast_panel.add_theme_stylebox_override("panel", toast_sb)
	_root_control.add_child(_save_toast_panel)

	_save_toast_label = Label.new()
	_save_toast_label.text = "Progres Tersimpan!"
	_save_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_save_toast_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_save_toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_save_toast_label.add_theme_font_size_override("font_size", 12)
	_save_toast_label.add_theme_color_override("font_color", Color(1.0, 0.98, 0.90))
	_save_toast_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_save_toast_panel.add_child(_save_toast_label)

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
	_storage_panel.offset_left = -212.0
	_storage_panel.offset_right = 212.0
	_storage_panel.offset_top = -476.0
	_storage_panel.offset_bottom = -104.0
	_storage_panel.visible = false
	_storage_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	_root_control.add_child(_storage_panel)

	var vbox := VBoxContainer.new()
	vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	vbox.offset_left = 20.0
	vbox.offset_right = -20.0
	vbox.offset_top = 16.0
	vbox.offset_bottom = -16.0
	vbox.add_theme_constant_override("separation", 8)
	_storage_panel.add_child(vbox)

	# Header judul + tombol tutup
	var header := HBoxContainer.new()
	vbox.add_child(header)

	var title := Label.new()
	title.text = "KOTAK LOADOUT & TAS"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 13)
	title.add_theme_color_override("font_color", Color(0.32, 0.16, 0.08))
	header.add_child(title)

	var btn_close := Button.new()
	btn_close.text = "X"
	btn_close.custom_minimum_size = Vector2(32, 28)
	btn_close.focus_mode = Control.FOCUS_NONE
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

	# Info tooltip / petunjuk tukar barang dalam kotak kertas rapi agar tidak pernah meluap
	var tip_panel := PanelContainer.new()
	tip_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var tip_sb := StyleBoxFlat.new()
	tip_sb.bg_color = Color(0.97, 0.93, 0.83, 0.92)
	tip_sb.border_color = Color(0.64, 0.45, 0.25, 0.9)
	tip_sb.border_width_left = 2
	tip_sb.border_width_top = 2
	tip_sb.border_width_right = 2
	tip_sb.border_width_bottom = 2
	tip_sb.anti_aliasing = false
	tip_sb.content_margin_left = 10
	tip_sb.content_margin_right = 10
	tip_sb.content_margin_top = 6
	tip_sb.content_margin_bottom = 6
	tip_panel.add_theme_stylebox_override("panel", tip_sb)
	vbox.add_child(tip_panel)

	_tooltip_label = Label.new()
	_tooltip_label.text = "Tap 2 slot (Tas / Hotbar) untuk memindahkan barang."
	_tooltip_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tooltip_label.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_tooltip_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_tooltip_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tooltip_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_tooltip_label.add_theme_font_size_override("font_size", 12)
	_tooltip_label.add_theme_color_override("font_color", Color(0.28, 0.16, 0.09))
	tip_panel.add_child(_tooltip_label)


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
	key_lbl.add_theme_color_override("font_color", Color(0.32, 0.18, 0.08, 0.96))
	key_lbl.add_theme_color_override("font_outline_color", Color(0.99, 0.96, 0.88, 0.95))
	key_lbl.add_theme_constant_override("outline_size", 2)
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
	if _active_name_label:
		_active_name_label.visible = not is_storage_open
	if _tooltip_label and is_storage_open:
		_tooltip_label.text = "Tap 2 slot (Tas / Hotbar) untuk memindahkan barang."
	if sfx:
		sfx.play("bag_rustle", -2.5, 0.05)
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


func _on_save_button_pressed() -> void:
	if save_manager and save_manager.has_method("save_game"):
		save_manager.call("save_game", "manual")


func _on_game_saved(reason: String, success: bool) -> void:
	if reason == "app_pause":
		return
	if success:
		var msg := "Progres Tersimpan!" if reason == "manual" else "Tersimpan Otomatis!"
		_show_hud_toast(msg, Color(0.14, 0.44, 0.20, 0.95))
	else:
		_show_hud_toast("Gagal menyimpan progres!", Color(0.68, 0.16, 0.14, 0.95))


func _on_game_loaded(success: bool) -> void:
	if success:
		_show_hud_toast("Progres Terakhir Dimuat!", Color(0.14, 0.34, 0.56, 0.95))


func _on_money_changed(new_money: int, delta: int) -> void:
	_update_money_display(new_money, delta)


func _update_money_display(new_money: int, delta: int) -> void:
	if _money_label:
		_money_label.text = _format_rupiah(new_money, false)
	if delta != 0 and _money_panel:
		_money_panel.pivot_offset = _money_panel.size * 0.5
		var tw := create_tween()
		tw.tween_property(_money_panel, "scale", Vector2(1.07, 1.07), 0.08).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tw.tween_property(_money_panel, "scale", Vector2.ONE, 0.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		_spawn_money_delta_popup(delta)


func _spawn_money_delta_popup(delta: int) -> void:
	if not _root_control or not _money_panel:
		return
	var lbl := Label.new()
	lbl.text = _format_rupiah(delta, true)
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	lbl.anchor_left = 1.0
	lbl.anchor_right = 1.0
	lbl.anchor_top = 0.0
	lbl.anchor_bottom = 0.0
	# Posisikan di sebelah kiri plakat saldo agar tidak pernah menimpa Toast Simpan di bawah saldo!
	lbl.offset_left = -410.0
	lbl.offset_right = -250.0
	lbl.offset_top = 66.0
	lbl.offset_bottom = 94.0
	lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lbl.add_theme_font_size_override("font_size", 14)
	lbl.add_theme_color_override("font_color", Color(0.55, 1.0, 0.52) if delta > 0 else Color(1.0, 0.56, 0.48))
	lbl.add_theme_color_override("font_outline_color", Color(0.10, 0.06, 0.05))
	lbl.add_theme_constant_override("outline_size", 3)
	_root_control.add_child(lbl)

	var tw := lbl.create_tween()
	tw.tween_property(lbl, "offset_top", 44.0, 0.85).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(lbl, "offset_bottom", 72.0, 0.85).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(lbl, "modulate:a", 0.0, 0.35).set_delay(0.50)
	tw.tween_callback(lbl.queue_free)


func _show_hud_toast(msg: String, bg_color: Color) -> void:
	if not _save_toast_panel or not _save_toast_label:
		return
	var sb := _save_toast_panel.get_theme_stylebox("panel")
	if sb is StyleBoxFlat:
		(sb as StyleBoxFlat).bg_color = bg_color
	_save_toast_label.text = msg
	_save_toast_panel.visible = true
	_save_toast_panel.modulate.a = 0.0

	if _save_toast_tween and _save_toast_tween.is_valid():
		_save_toast_tween.kill()
	_save_toast_tween = create_tween()
	_save_toast_tween.tween_property(_save_toast_panel, "modulate:a", 1.0, 0.16)
	_save_toast_tween.tween_interval(1.6)
	_save_toast_tween.tween_property(_save_toast_panel, "modulate:a", 0.0, 0.30)
	_save_toast_tween.tween_callback(func():
		if _save_toast_panel:
			_save_toast_panel.visible = false
	)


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


func _load_texture_safe(res_path: String) -> Texture2D:
	if ResourceLoader.exists(res_path):
		var loaded := load(res_path) as Texture2D
		if loaded:
			return loaded
	var abs_path := ProjectSettings.globalize_path(res_path)
	if FileAccess.file_exists(abs_path):
		var img := Image.load_from_file(abs_path)
		if img and not img.is_empty():
			return ImageTexture.create_from_image(img)
	return null


func _format_rupiah(amount: int, show_plus: bool = false) -> String:
	var negative := amount < 0
	var raw := str(absi(amount))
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


func is_point_over_ui(screen_pos: Vector2) -> bool:
	if _hotbar_panel and _hotbar_panel.visible and _hotbar_panel.get_global_rect().has_point(screen_pos):
		return true
	if _storage_panel and _storage_panel.visible and _storage_panel.get_global_rect().has_point(screen_pos):
		return true
	if _money_panel and _money_panel.visible and _money_panel.get_global_rect().has_point(screen_pos):
		return true
	if _btn_save and _btn_save.visible and _btn_save.get_global_rect().has_point(screen_pos):
		return true
	if _btn_mute and _btn_mute.visible and _btn_mute.get_global_rect().has_point(screen_pos):
		return true
	if _btn_bgm and _btn_bgm.visible and _btn_bgm.get_global_rect().has_point(screen_pos):
		return true
	return false
