# API de Cajas de Empleados

## Descripción General

El módulo de Cajas de Empleados permite gestionar cajas asignadas a empleados específicos dentro de una empresa. Cada caja tiene un balance y puede realizar movimientos financieros siguiendo las reglas de permisos establecidas.

## Características Principales

- **Gestión de cajas por empleado**: Asignar/desasignar empleados a cajas
- **Sistema de permisos**: Diferentes niveles de acceso según el tipo de usuario
- **Movimientos financieros**: Integración completa con el sistema de movimientos
- **Soft delete**: Las cajas se archivan en lugar de eliminarse físicamente
- **Validaciones robustas**: Verificación de permisos y estado de las cajas

## Estructura de Permisos

### Tipos de Usuario

1. **Admin/User**: Acceso completo a todas las cajas de su empresa
2. **Employee/Cashier**: Solo pueden ver y operar su caja asignada
3. **Usuarios sin empresa**: Pueden ver todas las empresas (vista global)

## Endpoints Disponibles

### 1. Crear Caja de Empleado
```http
POST /api/v1/Create
```

**Body:**
```json
{
  "name": "Caja Principal",
  "balance": 1000,
  "assigned_employee": "employee_id_optional"
}
```

### 2. Obtener Cajas de Empleados
```http
GET /api/v1/GetAll?limit=50&skip=0&include_archived=false&search=nombre
```

**Query Parameters:**
- `limit`: Número de registros (1-100, default: 50)
- `skip`: Registros a saltar (default: 0)
- `include_archived`: Incluir cajas archivadas (default: false)
- `search`: Búsqueda por nombre

### 3. Obtener Caja Específica
```http
GET /api/v1/Get/:box_id?include_movements=true&movements_limit=10
```

**Query Parameters:**
- `include_movements`: Incluir movimientos relacionados (default: false)
- `movements_limit`: Límite de movimientos (1-50, default: 10)

### 4. Actualizar Caja
```http
PUT /api/v1/Update/:box_id
```

**Body:**
```json
{
  "name": "Nuevo Nombre",
  "balance": 1500
}
```

### 5. Eliminar Caja (Soft Delete)
```http
DELETE /api/v1/Delete/:box_id
```

### 6. Asignar Empleado a Caja
```http
POST /api/v1/AssignEmployee
```

**Body:**
```json
{
  "box_id": "box_id",
  "employee_id": "employee_id_or_null_to_unassign"
}
```

### 7. Obtener Movimientos de Caja
```http
GET /api/v1/GetMovements/:box_id?limit=50&skip=0&start_date=2024-01-01&end_date=2024-12-31&movement_type=transfer&min_amount=100&max_amount=1000
```

**Query Parameters:**
- `limit`: Número de movimientos (1-100, default: 50)
- `skip`: Movimientos a saltar (default: 0)
- `start_date`: Fecha de inicio (YYYY-MM-DD)
- `end_date`: Fecha de fin (YYYY-MM-DD)
- `movement_type`: Tipo de movimiento (transfer, variable_expense, sale_payment, purchase_payment)
- `min_amount`: Monto mínimo
- `max_amount`: Monto máximo

### 8. Vista Global (Usuarios sin empresa)
```http
GET /api/v1/GetAllCompanies?limit=50&skip=0&include_archived=false&search=nombre
```

### 9. Crear Movimiento de Caja
```http
POST /api/v1/CreateMovement
```

**Body:**
```json
{
  "entity_type": "EmployeeBox",
  "target": "target_box_id",
  "source": "source_box_id",
  "amount": 500,
  "movement_type": "transfer",
  "description": "Transferencia entre cajas"
}
```

## Tipos de Movimiento

1. **transfer**: Transferencia entre entidades
2. **variable_expense**: Gasto variable
3. **sale_payment**: Pago de venta
4. **purchase_payment**: Pago de compra

## Respuestas de Error

### Códigos de Error Comunes

- `400`: Error de validación
- `401`: No autorizado
- `403`: Permisos insuficientes
- `404`: Recurso no encontrado
- `500`: Error interno del servidor

### Ejemplos de Errores

```json
{
  "success": false,
  "message": "No tienes permisos para ver esta caja.",
  "code": "INSUFFICIENT_PERMISSIONS"
}
```

```json
{
  "success": false,
  "message": "La caja especificada no existe o está archivada.",
  "code": "BOX_NOT_FOUND"
}
```

## Ejemplos de Uso

### Crear una caja y asignar empleado
```javascript
// 1. Crear caja
const box = await fetch('/api/v1/Create', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer token' },
  body: JSON.stringify({
    name: 'Caja Empleado 1',
    balance: 0,
    assigned_employee: 'employee_id'
  })
});

// 2. Realizar movimiento
const movement = await fetch('/api/v1/CreateMovement', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer token' },
  body: JSON.stringify({
    entity_type: 'EmployeeBox',
    target: 'box_id',
    source: 'company_id',
    amount: 1000,
    movement_type: 'transfer',
    description: 'Apertura de caja'
  })
});
```

## Notas Importantes

1. **Validación de permisos**: Cada endpoint valida automáticamente los permisos del usuario
2. **Transacciones**: Los movimientos se ejecutan en transacciones para garantizar consistencia
3. **Índices**: El modelo incluye índices optimizados para consultas frecuentes
4. **Auditoría**: Todos los cambios incluyen información de quién los realizó
5. **Integración**: El módulo se integra completamente con el sistema de movimientos existente

## Configuración

El módulo utiliza las siguientes configuraciones del sistema:

- **MongoDB**: Para almacenamiento de datos
- **JWT**: Para autenticación
- **Redis**: Para caché (si está configurado)
- **Socket.IO**: Para notificaciones en tiempo real

## Mantenimiento

### Índices de Base de Datos
```javascript
// Índices automáticos creados:
- { company: 1, isArchived: 1 }
- { assigned_employee: 1, isArchived: 1 }
- { company: 1, createdAt: -1 }
- { company: 1, name: 1 } (único, solo cajas activas)
```

### Limpieza de Datos
- Las cajas archivadas se mantienen para auditoría
- Los movimientos se conservan indefinidamente
- Se recomienda hacer backup regular de los datos

