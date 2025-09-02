"use strict"

// Catálogo centralizado de permisos asignables a Roles
// Mantener sincronizado con Frontend

const PERMISSIONS = [
  // Dashboard
  'view_dashboard',
  'edit_dashboard',
  'view_statistics',

  // Usuarios
  'view_users',
  'create_users',
  'edit_users',
  'delete_users',

  // Productos
  'view_products',
  'create_products',
  'edit_products',
  'delete_products',
  'import_products',

  // Ventas
  'view_sales',
  'create_sales',
  'void_sales',
  'apply_discounts',

  // Inventario
  'view_inventory',
  'adjust_inventory',
  'transfer_inventory',

  // Reportes
  'view_reports',

  // Configuración
  'configure_system',
  'manage_roles',
  'manage_permissions',

  // Clientes
  'view_customers',
  'create_customers',
  'edit_customers',
  'delete_customers',

  // Proveedores
  'view_suppliers',
  'create_suppliers',
  'edit_suppliers',
  'delete_suppliers',

  // Compras
  'view_purchases',
  'create_purchases',
  'void_purchases',

  // Finanzas
  'view_finances',
  'register_expenses',
  'manage_cash',

  // Restaurant
  'view_restaurant',
  'manage_tables',
  'manage_kitchen',

  // Créditos
  'view_credits',
  'grant_credits',
  'collect_credits',

  // Punto de Venta (POS)
  'save_for_later',
  'clean_biller',
  'register_order',
  'register_order_and_print',
  'register_quote',
  'print_last_invoice',
  'show_profit_from_sale',
  'see_order_list',
  'see_sales_list',
  'add_customer_to_invoice',
  'add_custom_price_to_item',
  'add_observation_to_item',
  'see_cash_raised',
  'record_variable_expenses',
  'register_cash_transfer',
  'register_product',
  'register_client',
  'go_to_order_reports',
  'go_to_sale_reports',
  'go_to_purchase_reports',

  // Cajas de Empleados
  'view_employee_box',
  'view_all_employee_boxes',
  'manage_employee_boxes',
  'create_employee_box_transactions',
  'create_any_box_transactions',
]

const PERMISSIONS_SET = new Set(PERMISSIONS)

module.exports = {
  PERMISSIONS,
  PERMISSIONS_SET,
}


