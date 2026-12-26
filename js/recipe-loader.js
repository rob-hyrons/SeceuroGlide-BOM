(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const norm = SWS.norm;
  const num = SWS.num;

  const AUTO_RECIPE_PATHS = [
    "data/Product-Recipes.xlsx",
    "Product-Recipes.xlsx"
  ];

  function createStarterRecipes() {
    return {
      products: [
        {
          product_id: "SG_COMPACT",
          product_name: "SeceuroGlide Compact (55mm)",
          dim_mode: "over_guide",
          min_w_mm: 1050, max_w_mm: 3000, w_step_mm: 100,
          min_h_mm: 1700, max_h_mm: 2150, h_step_mm: 50,
          clear_w_formula: "OW - 120",
          clear_h_formula: "GH - 90",
          overall_h_formula: "GH + boxSize",
          slat_pitch_mm: 55,
          slat_qty_formula: "ceil((GH - 25) / 55)",
          curtain_w_formula: "OW - 75",
          axle_len_formula: "OW - 65",
          axle_diameter_mm: 60,
          torque_safety_factor: 1.3,
          slat_filter_keyword: "CD300",
          default_slat_code: "SL300WH",
          mfg_prepick_min: 15, mfg_cut_factor: 0.20,
          mfg_asm_per_slat: 1.10, mfg_asm_base: 30,
          mfg_bottom_min: 18, mfg_axle_per_m: 4.0, mfg_axle_base: 25,
          mfg_guide_per_m: 6.0, mfg_guide_base: 25, mfg_pack_min: 35
        },
        {
          product_id: "AG55",
          product_name: "AG55 (55mm Starter)",
          dim_mode: "over_guide",
          min_w_mm: 1050, max_w_mm: 3000, w_step_mm: 100,
          min_h_mm: 1700, max_h_mm: 2150, h_step_mm: 50,
          clear_w_formula: "OW - 120",
          clear_h_formula: "GH - 90",
          overall_h_formula: "GH + boxSize",
          slat_pitch_mm: 55,
          slat_qty_formula: "ceil((GH - 25) / 55)",
          curtain_w_formula: "OW - 75",
          axle_len_formula: "OW - 65",
          axle_diameter_mm: 60,
          torque_safety_factor: 1.3,
          slat_filter_keyword: "CD300",
          default_slat_code: "SL300WH",
          mfg_prepick_min: 15, mfg_cut_factor: 0.20,
          mfg_asm_per_slat: 1.10, mfg_asm_base: 30,
          mfg_bottom_min: 18, mfg_axle_per_m: 4.0, mfg_axle_base: 25,
          mfg_guide_per_m: 6.0, mfg_guide_base: 25, mfg_pack_min: 35
        },
        {
          product_id: "LT",
          product_name: "SeceuroGlide LT (77mm Starter)",
          dim_mode: "over_guide",
          min_w_mm: 1800, max_w_mm: 5200, w_step_mm: 100,
          min_h_mm: 1900, max_h_mm: 3000, h_step_mm: 100,
          clear_w_formula: "OW - 180",
          clear_h_formula: "GH - 100",
          overall_h_formula: "GH + boxSize",
          slat_pitch_mm: 77,
          slat_qty_formula: "ceil((GH + 50) / 77)",
          curtain_w_formula: "OW - 100",
          axle_len_formula: "OW - 80",
          axle_diameter_mm: 70,
          torque_safety_factor: 1.3,
          slat_filter_keyword: "CD77",
          default_slat_code: "SL770WH",
          mfg_prepick_min: 15, mfg_cut_factor: 0.22,
          mfg_asm_per_slat: 1.20, mfg_asm_base: 35,
          mfg_bottom_min: 20, mfg_axle_per_m: 4.5, mfg_axle_base: 30,
          mfg_guide_per_m: 6.5, mfg_guide_base: 28, mfg_pack_min: 35
        }
      ],
      options: [
        {
          product_id: "*",
          option_key: "build",
          label: "Part Build",
          control_type: "select",
          choices: "none:Full Door|curtain_only:Curtain Only|axle_only:Axle Assembly Only",
          default_value: "none"
        },
        {
          product_id: "SG_COMPACT",
          option_key: "box",
          label: "Box",
          control_type: "select",
          choices: "full:Full Box (Top+Bottom)|half:Half Box (90° Top)|none:No Box (Endplates Only)",
          default_value: "full"
        },
        {
          product_id: "AG55",
          option_key: "box",
          label: "Box",
          control_type: "select",
          choices: "full:Full Box (Top+Bottom)|half:Half Box (90° Top)|none:No Box (Endplates Only)",
          default_value: "full"
        },
        {
          product_id: "LT",
          option_key: "box",
          label: "Box",
          control_type: "select",
          choices: "full:Full Box|half:Half Box|none:No Box",
          default_value: "full"
        },
        {
          product_id: "LT",
          option_key: "motor_group",
          label: "Motor",
          control_type: "select",
          choices: "somfy:Somfy|nrg:NRG",
          default_value: "somfy"
        }
      ],
      boxEndplates: [
        { product_id: "SG_COMPACT", min_h_mm: 1700, max_h_mm: 2150, ep_size_mm: 205, box_size_mm: 205, endplate_code: "BX751E0", box_top_code: "BX050TW", box_bot_code: "BX050BW", notes: "205mm Box" },
        { product_id: "AG55", min_h_mm: 1700, max_h_mm: 2150, ep_size_mm: 205, box_size_mm: 205, endplate_code: "BX751E0", box_top_code: "BX050TW", box_bot_code: "BX050BW", notes: "205mm Box" },
        { product_id: "LT", min_h_mm: 1900, max_h_mm: 2400, ep_size_mm: 250, box_size_mm: 250, endplate_code: "EP250", box_top_code: "BX250TW", box_bot_code: "BX250BW", notes: "250mm Box" },
        { product_id: "LT", min_h_mm: 2401, max_h_mm: 3000, ep_size_mm: 300, box_size_mm: 300, endplate_code: "EP300", box_top_code: "BX300TW", box_bot_code: "BX300BW", notes: "300mm Box" }
      ],
      motors: [
        { product_id: "SG_COMPACT", motor_group: "default", min_torque_nm: 0, max_torque_nm: 9999, min_weight_kg: 0, max_weight_kg: 999, max_width_mm: 3000, max_height_mm: 2150, motor_code: "MT850A1", motor_name: "S/Drive 50Nm Compact Motor", extra_time_min: 0 },
        { product_id: "AG55", motor_group: "default", min_torque_nm: 0, max_torque_nm: 9999, min_weight_kg: 0, max_weight_kg: 999, max_width_mm: 3000, max_height_mm: 2150, motor_code: "MT850A1", motor_name: "S/Drive 50Nm AG55 Motor", extra_time_min: 0 },
        { product_id: "LT", motor_group: "somfy", min_torque_nm: 0, max_torque_nm: 50, min_weight_kg: 0, max_weight_kg: 80, max_width_mm: 5200, max_height_mm: 3000, motor_code: "MT_SOMFY_50", motor_name: "Somfy 50Nm", extra_time_min: 0 },
        { product_id: "LT", motor_group: "somfy", min_torque_nm: 50.01, max_torque_nm: 90, min_weight_kg: 0, max_weight_kg: 140, max_width_mm: 5200, max_height_mm: 3000, motor_code: "MT_SOMFY_80", motor_name: "Somfy 80Nm", extra_time_min: 5 },
        { product_id: "LT", motor_group: "nrg", min_torque_nm: 0, max_torque_nm: 100, min_weight_kg: 0, max_weight_kg: 160, max_width_mm: 5200, max_height_mm: 3000, motor_code: "NRG 100", motor_name: "NRG 100Nm", extra_time_min: 0 }
      ],
      axlesSb: [
        { product_id: "SG_COMPACT", min_width_mm: 0, max_width_mm: 3000, min_torque_nm: 0, max_torque_nm: 9999, min_weight_kg: 0, max_weight_kg: 999, axle_code: "AX658R0", axle_name: "60mm Octagonal", axle_dia_mm: 60, sb_code: "", sb_name: "None", sb_shaft_code: "", collar_code: "AX600C0", extra_time_min: 0 },
        { product_id: "AG55", min_width_mm: 0, max_width_mm: 3000, min_torque_nm: 0, max_torque_nm: 9999, min_weight_kg: 0, max_weight_kg: 999, axle_code: "AX658R0", axle_name: "60mm Octagonal", axle_dia_mm: 60, sb_code: "", sb_name: "None", sb_shaft_code: "", collar_code: "AX600C0", extra_time_min: 0 },
        { product_id: "LT", min_width_mm: 0, max_width_mm: 3600, min_torque_nm: 0, max_torque_nm: 60, min_weight_kg: 0, max_weight_kg: 90, axle_code: "AX70_OCT", axle_name: "70mm Octagonal", axle_dia_mm: 70, sb_code: "", sb_name: "Not Required", sb_shaft_code: "", collar_code: "AX70_COLLAR", extra_time_min: 0 },
        { product_id: "LT", min_width_mm: 0, max_width_mm: 5200, min_torque_nm: 0, max_torque_nm: 120, min_weight_kg: 0, max_weight_kg: 180, axle_code: "AX102", axle_name: "102mm Tube", axle_dia_mm: 102, sb_code: "SD140B0", sb_name: "Safety Brake", sb_shaft_code: "SD141B0", collar_code: "AX102_COLLAR", extra_time_min: 16 }
      ],
      bomRecipes: [
        // ================= SG_COMPACT (All 43 parts) =================
        // Curtain Zone
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Curtain", stock_code: "@SLAT_CODE", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "slatQty", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 0, cost_fallback: 1.26, rule_tag: "W/H", notes: "" },
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Bottom Slat", stock_code: "BS110E1", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "1", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 5000, cost_fallback: 2.33, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Safety Edge", stock_code: "BS771B1", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "1", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 1.60, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Safety Edge", stock_code: "BS780B1", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "2", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.14, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Curtain", stock_code: "EL301I0", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "floor(slatQty / 2) * 2", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.05, rule_tag: "H", notes: "" },
        { product_id: "SG_COMPACT", zone: "Curtain", group_label: "Curtain", stock_code: "SL404A0", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "(slatQty + 1) * 3", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.002, rule_tag: "H", notes: "" },

        // Guides Zone
        { product_id: "SG_COMPACT", zone: "Guides", group_label: "Guide", stock_code: "GU404A0", desc_override: "", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "GH", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 4600, cost_fallback: 3.26, rule_tag: "H", notes: "" },
        { product_id: "SG_COMPACT", zone: "Guides", group_label: "Guide", stock_code: "GU033B0", desc_override: "", condition: "build == \"none\"", qty_formula: "4", len_formula_mm: "GH", unit_mode: "per_m", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.33, rule_tag: "H", notes: "" },
        { product_id: "SG_COMPACT", zone: "Guides", group_label: "Guide", stock_code: "GU501PC", desc_override: "PC Cost for Guides Per m", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "GH", unit_mode: "per_m", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.48, rule_tag: "H", notes: "" },

        // Axle & Box Zone
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "@AXLE_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "axleLen", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 5000, cost_fallback: 1.40, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "@COLLAR_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "max(2, ceil(axleLen / 1000))", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.29, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "AX070L0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "max(2, ceil(curtainW / 700))", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 2.78, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "AX070C0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "2 * max(2, ceil(curtainW / 700))", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.24, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "AX280B0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.20, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Axle", stock_code: "AX606E0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 1.20, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "@MOTOR_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 20.07, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "MT710P0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.43, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "MK700B3", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.12, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "MT110M1", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 1.86, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "MT902M2", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Motor", stock_code: "MT909M0", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Box", stock_code: "@ENDPLATE_CODE", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 21.51, rule_tag: "F", notes: "Pair" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Box", stock_code: "@BOX_TOP_CODE", desc_override: "", condition: "build == \"none\" && box != \"none\"", qty_formula: "1", len_formula_mm: "OW - 6", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 6000, cost_fallback: 6.83, rule_tag: "W", notes: "" },
        { product_id: "SG_COMPACT", zone: "Axle & Box", group_label: "Box", stock_code: "@BOX_BOT_CODE", desc_override: "", condition: "build == \"none\" && box == \"full\"", qty_formula: "1", len_formula_mm: "OW - 6", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 6000, cost_fallback: 5.12, rule_tag: "W", notes: "" },

        // Accessories, Electrical, Fixings, Literature & Packaging Zone
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Electrical", stock_code: "EC499O0", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 106.23, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Accessories", stock_code: "GU01001", desc_override: "", condition: "build == \"none\"", qty_formula: "ceil((2 * GH) / 400)", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.03, rule_tag: "H", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Accessories", stock_code: "GU031B0", desc_override: "", condition: "build == \"none\"", qty_formula: "3", len_formula_mm: "756", unit_mode: "per_m", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.79, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Accessories", stock_code: "GU800B2", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 1.70, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Accessories", stock_code: "HARIBO BAG", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.09, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI016WS", desc_override: "", condition: "build == \"none\"", qty_formula: "4", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.01, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI022WS", desc_override: "", condition: "build == \"none\"", qty_formula: "10", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.01, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI025WS", desc_override: "", condition: "build == \"none\"", qty_formula: "8", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.02, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI040WS", desc_override: "", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.02, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI091WS", desc_override: "", condition: "build == \"none\"", qty_formula: "6", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.01, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI118WS", desc_override: "", condition: "build == \"none\"", qty_formula: "4", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.03, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI128WS", desc_override: "", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.03, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Fixing", stock_code: "WI191WS", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.01, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Literature", stock_code: "MK527F0", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.08, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Literature", stock_code: "MK540F0", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.04, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Literature", stock_code: "MK139B1", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.04, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Literature", stock_code: "MK667B0", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.13, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Literature", stock_code: "MK708B3", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0.42, rule_tag: "F", notes: "" },
        { product_id: "SG_COMPACT", zone: "Accessories", group_label: "Packaging", stock_code: "TEXT", desc_override: "Theoretical Packaging Cost", condition: "build != \"axle_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 13.98, rule_tag: "F", notes: "" },

        // ================= AG55 (Starter copy — edit in Excel) =================
        { product_id: "AG55", zone: "Curtain", group_label: "Curtain", stock_code: "@SLAT_CODE", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "slatQty", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 0, cost_fallback: 1.26, rule_tag: "W/H", notes: "" },
        { product_id: "AG55", zone: "Curtain", group_label: "Bottom Slat", stock_code: "BS110E1", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "1", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 5000, cost_fallback: 2.33, rule_tag: "W", notes: "" },
        { product_id: "AG55", zone: "Guides", group_label: "Guide", stock_code: "GU404A0", desc_override: "", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "GH", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 4600, cost_fallback: 3.26, rule_tag: "H", notes: "" },
        { product_id: "AG55", zone: "Axle & Box", group_label: "Axle", stock_code: "@AXLE_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "axleLen", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 5000, cost_fallback: 1.40, rule_tag: "W", notes: "" },
        { product_id: "AG55", zone: "Axle & Box", group_label: "Box", stock_code: "@ENDPLATE_CODE", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 21.51, rule_tag: "F", notes: "" },
        { product_id: "AG55", zone: "Axle & Box", group_label: "Motor", stock_code: "@MOTOR_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 20.07, rule_tag: "F", notes: "" },

        // ================= LT (Starter 77mm template) =================
        { product_id: "LT", zone: "Curtain", group_label: "Curtain", stock_code: "@SLAT_CODE", desc_override: "", condition: "build != \"axle_only\"", qty_formula: "slatQty", len_formula_mm: "curtainW", unit_mode: "per_m", waste_rule: "half_bar", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "W/H", notes: "" },
        { product_id: "LT", zone: "Guides", group_label: "Guide", stock_code: "GU77_STD", desc_override: "LT Guide Channel (Placeholder)", condition: "build == \"none\"", qty_formula: "2", len_formula_mm: "GH", unit_mode: "per_m", waste_rule: "full_bar", stock_bar_mm: 5000, cost_fallback: 0, rule_tag: "H", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Axle", stock_code: "@AXLE_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "axleLen", unit_mode: "per_m", waste_rule: "full_bar", stock_bar_mm: 6000, cost_fallback: 0, rule_tag: "W", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Safety Brake", stock_code: "@SB_CODE", desc_override: "", condition: "build != \"curtain_only\" && hasSafetyBrake", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Safety Brake", stock_code: "@SB_SHAFT_CODE", desc_override: "", condition: "build != \"curtain_only\" && hasSafetyBrake && hasSbShaft", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Box", stock_code: "@ENDPLATE_CODE", desc_override: "", condition: "build == \"none\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Box", stock_code: "@BOX_TOP_CODE", desc_override: "", condition: "build == \"none\" && box != \"none\"", qty_formula: "1", len_formula_mm: "OW - 6", unit_mode: "per_m", waste_rule: "full_bar", stock_bar_mm: 6000, cost_fallback: 0, rule_tag: "W", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Box", stock_code: "@BOX_BOT_CODE", desc_override: "", condition: "build == \"none\" && box == \"full\"", qty_formula: "1", len_formula_mm: "OW - 6", unit_mode: "per_m", waste_rule: "full_bar", stock_bar_mm: 6000, cost_fallback: 0, rule_tag: "W", notes: "" },
        { product_id: "LT", zone: "Axle & Box", group_label: "Motor", stock_code: "@MOTOR_CODE", desc_override: "", condition: "build != \"curtain_only\"", qty_formula: "1", len_formula_mm: "0", unit_mode: "auto", waste_rule: "none", stock_bar_mm: 0, cost_fallback: 0, rule_tag: "F", notes: "" }
      ]
    };
  }

  function findSheet(wb, candidates) {
    const names = wb.SheetNames || [];
    for (const c of candidates) {
      const hit = names.find(n => norm(n) === norm(c) || norm(n).includes(norm(c)));
      if (hit) return wb.Sheets[hit];
    }
    return null;
  }

  function sheetToRows(ws) {
    if (!ws) return [];
    const raw = XLSX.utils.sheet_to_json(ws, { defval: "" });
    return raw.map(obj => {
      const cleaned = {};
      Object.keys(obj).forEach(k => {
        cleaned[norm(k).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")] = obj[k];
      });
      return cleaned;
    });
  }

  function isRecipeWorkbook(wb) {
    const names = (wb.SheetNames || []).map(n => norm(n));
    return names.some(n => n === "products" || n === "bom_recipes" || n === "bom recipes");
  }

  function parseRecipeWorkbook(wb, sourceName) {
    const prodWs = findSheet(wb, ["Products"]);
    const optWs = findSheet(wb, ["Product_Options", "Product Options"]);
    const boxWs = findSheet(wb, ["Box_Endplate_Lookup", "Box Endplate Lookup", "Endplate_Lookup"]);
    const motorWs = findSheet(wb, ["Motor_Lookup", "Motor Lookup"]);
    const axleWs = findSheet(wb, ["Axle_SafetyBrake_Lookup", "Axle SafetyBrake Lookup", "Axle_Lookup"]);
    const recipeWs = findSheet(wb, ["BOM_Recipes", "BOM Recipes"]);

    const productsRaw = sheetToRows(prodWs);
    const recipesRaw = sheetToRows(recipeWs);
    if (!productsRaw.length || !recipesRaw.length) {
      alert("Workbook must contain valid 'Products' and 'BOM_Recipes' tabs.");
      return false;
    }

    const products = productsRaw
      .filter(r => String(r.product_id || "").trim())
      .map(r => ({
        product_id: String(r.product_id).trim(),
        product_name: String(r.product_name || r.product_id).trim(),
        dim_mode: norm(r.dim_mode) === "clear_opening" ? "clear_opening" : "over_guide",
        min_w_mm: num(r.min_w_mm) || 1000,
        max_w_mm: num(r.max_w_mm) || 3000,
        w_step_mm: Math.max(50, num(r.w_step_mm) || 100),
        min_h_mm: num(r.min_h_mm) || 1500,
        max_h_mm: num(r.max_h_mm) || 2500,
        h_step_mm: Math.max(25, num(r.h_step_mm) || 50),
        clear_w_formula: String(r.clear_w_formula || "OW").trim(),
        clear_h_formula: String(r.clear_h_formula || "GH").trim(),
        overall_h_formula: String(r.overall_h_formula || "GH + boxSize").trim(),
        slat_pitch_mm: num(r.slat_pitch_mm) || 55,
        slat_qty_formula: String(r.slat_qty_formula || "ceil(GH / 55)").trim(),
        curtain_w_formula: String(r.curtain_w_formula || "OW - 75").trim(),
        axle_len_formula: String(r.axle_len_formula || "OW - 65").trim(),
        axle_diameter_mm: num(r.axle_diameter_mm) || 60,
        torque_safety_factor: num(r.torque_safety_factor) || 1.3,
        slat_filter_keyword: String(r.slat_filter_keyword || "").trim(),
        default_slat_code: String(r.default_slat_code || "").trim().toUpperCase(),
        mfg_prepick_min: num(r.mfg_prepick_min),
        mfg_cut_factor: num(r.mfg_cut_factor),
        mfg_asm_per_slat: num(r.mfg_asm_per_slat),
        mfg_asm_base: num(r.mfg_asm_base),
        mfg_bottom_min: num(r.mfg_bottom_min),
        mfg_axle_per_m: num(r.mfg_axle_per_m),
        mfg_axle_base: num(r.mfg_axle_base),
        mfg_guide_per_m: num(r.mfg_guide_per_m),
        mfg_guide_base: num(r.mfg_guide_base),
        mfg_pack_min: num(r.mfg_pack_min)
      }));

    const options = sheetToRows(optWs)
      .filter(r => String(r.option_key || "").trim())
      .map(r => ({
        product_id: String(r.product_id || "*").trim(),
        option_key: String(r.option_key).trim(),
        label: String(r.label || r.option_key).trim(),
        control_type: norm(r.control_type) === "checkbox" ? "checkbox" : "select",
        choices: String(r.choices || "").trim(),
        default_value: String(r.default_value ?? "").trim()
      }));

    const boxEndplates = sheetToRows(boxWs)
      .filter(r => String(r.product_id || "").trim())
      .map(r => ({
        product_id: String(r.product_id).trim(),
        min_h_mm: num(r.min_h_mm),
        max_h_mm: num(r.max_h_mm) || 99999,
        ep_size_mm: num(r.ep_size_mm),
        box_size_mm: num(r.box_size_mm),
        endplate_code: String(r.endplate_code || "").trim().toUpperCase(),
        box_top_code: String(r.box_top_code || "").trim().toUpperCase(),
        box_bot_code: String(r.box_bot_code || "").trim().toUpperCase(),
        notes: String(r.notes || "").trim()
      }));

    const motors = sheetToRows(motorWs)
      .filter(r => String(r.product_id || "").trim())
      .map(r => ({
        product_id: String(r.product_id).trim(),
        motor_group: String(r.motor_group || "default").trim(),
        min_torque_nm: num(r.min_torque_nm),
        max_torque_nm: num(r.max_torque_nm) || 99999,
        min_weight_kg: num(r.min_weight_kg),
        max_weight_kg: num(r.max_weight_kg) || 99999,
        max_width_mm: num(r.max_width_mm) || 99999,
        max_height_mm: num(r.max_height_mm) || 99999,
        motor_code: String(r.motor_code || "").trim().toUpperCase(),
        motor_name: String(r.motor_name || r.motor_code || "").trim(),
        extra_time_min: num(r.extra_time_min)
      }));

    const axlesSb = sheetToRows(axleWs)
      .filter(r => String(r.product_id || "").trim())
      .map(r => ({
        product_id: String(r.product_id).trim(),
        min_width_mm: num(r.min_width_mm),
        max_width_mm: num(r.max_width_mm) || 99999,
        min_torque_nm: num(r.min_torque_nm),
        max_torque_nm: num(r.max_torque_nm) || 99999,
        min_weight_kg: num(r.min_weight_kg),
        max_weight_kg: num(r.max_weight_kg) || 99999,
        axle_code: String(r.axle_code || "").trim().toUpperCase(),
        axle_name: String(r.axle_name || r.axle_code || "").trim(),
        axle_dia_mm: num(r.axle_dia_mm),
        sb_code: String(r.sb_code || "").trim().toUpperCase(),
        sb_name: String(r.sb_name || "").trim(),
        sb_shaft_code: String(r.sb_shaft_code || "").trim().toUpperCase(),
        collar_code: String(r.collar_code || "").trim().toUpperCase(),
        extra_time_min: num(r.extra_time_min)
      }));

    const bomRecipes = recipesRaw
      .filter(r => String(r.product_id || "").trim() && String(r.stock_code || "").trim())
      .map(r => ({
        product_id: String(r.product_id).trim(),
        zone: String(r.zone || "Accessories").trim(),
        group_label: String(r.group_label || r.zone || "Component").trim(),
        stock_code: String(r.stock_code).trim().toUpperCase(),
        desc_override: String(r.desc_override || "").trim(),
        condition: String(r.condition || "always").trim(),
        qty_formula: String(r.qty_formula || "1").trim(),
        len_formula_mm: String(r.len_formula_mm || "0").trim(),
        unit_mode: String(r.unit_mode || "auto").trim().toLowerCase(),
        waste_rule: String(r.waste_rule || "none").trim().toLowerCase(),
        stock_bar_mm: num(r.stock_bar_mm),
        cost_fallback: num(r.cost_fallback),
        rule_tag: String(r.rule_tag || "F").trim(),
        notes: String(r.notes || "").trim()
      }));

    SWS.state.recipes = { products, options, boxEndplates, motors, axlesSb, bomRecipes };
    SWS.state.recipeSource = sourceName || "Imported Excel";
    if (!products.some(p => p.product_id === SWS.state.activeProductId)) {
      SWS.state.activeProductId = products[0].product_id;
    }
    return true;
  }

  function parseRecipeFile(file, onDone) {
    if (typeof XLSX === "undefined") {
      alert("SheetJS library did not load.");
      return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        if (parseRecipeWorkbook(wb, file.name) && onDone) {
          onDone(file.name);
        }
      } catch (err) {
        alert("Failed to parse recipe workbook: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  async function tryAutoLoadRecipes() {
    if (typeof XLSX === "undefined") return false;
    for (const path of AUTO_RECIPE_PATHS) {
      try {
        const resp = await fetch(encodeURI(path), { cache: "no-store" });
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
        if (parseRecipeWorkbook(wb, path)) return true;
      } catch {
        // Fall back to starter recipes
      }
    }
    return false;
  }

  function exportRecipesXlsx(recipes, filename) {
    if (typeof XLSX === "undefined") {
      alert("SheetJS library did not load.");
      return;
    }
    const r = recipes || SWS.state.recipes || createStarterRecipes();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.products), "Products");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.options), "Product_Options");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.boxEndplates), "Box_Endplate_Lookup");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.motors), "Motor_Lookup");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.axlesSb), "Axle_SafetyBrake_Lookup");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.bomRecipes), "BOM_Recipes");
    XLSX.writeFile(wb, filename || "Product-Recipes.xlsx");
  }

  function validateRecipes(recipes, productId) {
    const r = recipes || SWS.state.recipes;
    if (!r) return [];
    const issues = [];

    const prodList = productId ? r.products.filter(p => p.product_id === productId) : r.products;
    for (const p of prodList) {
      ["clear_w_formula", "clear_h_formula", "overall_h_formula", "slat_qty_formula", "curtain_w_formula", "axle_len_formula"].forEach(f => {
        const chk = SWS.Expr.validate(p[f]);
        if (!chk.ok) issues.push({ scope: p.product_id, item: f, message: chk.error });
      });
    }

    const recList = productId ? r.bomRecipes.filter(x => x.product_id === productId || x.product_id === "*") : r.bomRecipes;
    for (const row of recList) {
      ["condition", "qty_formula", "len_formula_mm"].forEach(f => {
        const chk = SWS.Expr.validate(row[f]);
        if (!chk.ok) issues.push({ scope: row.product_id, item: `${row.stock_code} (${f})`, message: chk.error });
      });
      if (!row.stock_code.startsWith("@") && SWS.state.stockMap.size > 0 && !(row.cost_fallback > 0)) {
        const codes = row.stock_code.split("|").map(s => s.trim()).filter(Boolean);
        const missing = codes.filter(c => !SWS.StockHub.getStockEntry(c));
        if (missing.length) {
          issues.push({ scope: row.product_id, item: missing.join(", "), message: "Stock code not found in SWS Stock Hub (and no cost_fallback set)" });
        }
      }
    }
    return issues;
  }

  SWS.Recipes = {
    createStarterRecipes,
    isRecipeWorkbook,
    parseRecipeWorkbook,
    parseRecipeFile,
    tryAutoLoadRecipes,
    exportRecipesXlsx,
    validateRecipes
  };
})(window);