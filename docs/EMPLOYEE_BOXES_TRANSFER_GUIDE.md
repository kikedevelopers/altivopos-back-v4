# Guía de Transferencias de Cajas de Empleados

## Descripción General

El sistema de transferencias de cajas de empleados permite realizar movimientos de dinero entre diferentes entidades financieras, incluyendo:

- **Cajas de Empleados** (EmployeeBox)
- **Caja Principal** (Company)
- **Bancos** (Bank)
- **Bolsillos** (Pocket)

## Arquitectura del Sistema

### Backend

#### 1. Modelo de Movimientos
```javascript
// Movement.js
{
    target: ObjectId,           // Entidad destino
    target_entity: String,      // Tipo de entidad destino
    source: ObjectId,           // Entidad origen
    source_entity: String,      // Tipo de entidad origen
    movement_type: 'transfer',  // Tipo de movimiento
    amount: Number,             // Monto
    company: ObjectId,          // Empresa
    created_by: {               // Usuario que creó el movimiento
        _id: ObjectId,
        name: String
    }
}
```

#### 2. Entidades Válidas
```javascript
// constants.js
ENTITIES_MOVEMENTS: [
    'Company',        // Caja principal
    'Pocket',         // Bolsillos
    'Bank',           // Bancos
    'EmployeeBox',    // Cajas de empleados
    'VariableExpense', // Gastos variables
    'Invoices',       // Facturas
    'Users',          // Usuarios
    'Employees',      // Empleados
    'Purchase'        // Compras
]
```

#### 3. Tipos de Movimiento
```javascript
MOVEMENTS_TYPES: [
    'transfer',           // Transferencia entre entidades
    'variable_expense',   // Gasto variable
    'sale_payment',       // Pago de venta
    'purchase_payment'    // Pago de compra
]
```

### Frontend

#### 1. Componente de Transferencia
- **BoxEmployeeTransfer**: Botón que abre el modal de transferencia
- **BoxEmployeeTransferForm**: Formulario de transferencia
- **useBoxEmployeeTransfer**: Hook personalizado para manejar la lógica

#### 2. Selector de Entidades
- **SelectFinancialStatement**: Componente que muestra todas las entidades financieras
- Incluye caja principal, bancos, bolsillos y cajas de empleados
- Agrupa por categorías para mejor organización

## Flujo de Transferencia

### 1. Inicio de Transferencia
```javascript
// Usuario hace clic en "Transferir"
<BoxEmployeeTransfer 
    fixed_source={box_id}  // Caja origen fija (opcional)
    disabled={balance <= 0}
/>
```

### 2. Selección de Entidades
```javascript
// Selector de origen y destino
<SelectFinancialStatement
    label="Origen"
    {...sourceProps}
/>
<SelectFinancialStatement
    label="Destino"
    {...targetProps}
/>
```

### 3. Validaciones
- **Saldo suficiente**: Verifica que la entidad origen tenga saldo disponible
- **Entidades diferentes**: Origen y destino no pueden ser la misma
- **Permisos**: Valida permisos del usuario según su tipo
- **Estado**: Verifica que las entidades no estén archivadas

### 4. Creación del Movimiento
```javascript
// Datos enviados al backend
{
    target: "target_entity_id",
    source: "source_entity_id",
    amount: 1000,
    movement_type: "transfer",
    description: "Transferencia entre cajas",
    entity_type: "EmployeeBox"
}
```

### 5. Procesamiento en Backend
```javascript
// 1. Validar permisos específicos de cajas de empleados
await this.validateEmployeeBoxPermissions(payload)

// 2. Validar estado de las cajas
await this.validateEmployeeBoxStatus(payload)

// 3. Ejecutar movimiento usando lógica base
const result = await super.exec(payload)
```

## Casos de Uso

### 1. Transferencia entre Cajas de Empleados
```
Origen: Caja Empleado A
Destino: Caja Empleado B
Monto: $500
Resultado: 
- Caja A: -$500
- Caja B: +$500
```

### 2. Transferencia de Caja Principal a Caja de Empleado
```
Origen: Caja Principal
Destino: Caja Empleado
Monto: $1000
Resultado:
- Caja Principal: -$1000
- Caja Empleado: +$1000
```

### 3. Transferencia de Caja de Empleado a Banco
```
Origen: Caja Empleado
Destino: Banco ABC
Monto: $750
Resultado:
- Caja Empleado: -$750
- Banco ABC: +$750
```

## Validaciones de Seguridad

### 1. Permisos por Tipo de Usuario
```javascript
// Admin/User: Acceso completo a todas las cajas de su empresa
if (user.user_type === 'admin' || user.user_type === 'user') {
    // Puede transferir entre cualquier entidad de su empresa
}

// Employee/Cashier: Solo su caja asignada
if (user.user_type === 'employee' || user.user_type === 'cashier') {
    // Solo puede operar con su caja asignada
    if (!box.assigned_employee || box.assigned_employee !== user._id) {
        throw new Error('Permisos insuficientes')
    }
}
```

### 2. Validaciones de Estado
```javascript
// Verificar que las cajas no estén archivadas
if (targetBox.isArchived || sourceBox.isArchived) {
    throw new Error('Caja archivada, no puede realizar movimientos')
}
```

### 3. Validaciones de Saldo
```javascript
// Verificar saldo suficiente en origen
if (source_entity_data.balance < amount) {
    throw new Error(`Saldo insuficiente: ${source_entity_data.balance}`)
}
```

## Transacciones

### 1. Atomicidad
```javascript
// Todas las operaciones se ejecutan en una transacción
await session.startTransaction()
try {
    // 1. Crear movimiento
    const movement = await Movement.create([movementData], { session })
    
    // 2. Actualizar balance destino
    await targetModel.updateOne({ _id: target }, { $inc: { balance: amount } }, { session })
    
    // 3. Actualizar balance origen
    await sourceModel.updateOne({ _id: source }, { $inc: { balance: -amount } }, { session })
    
    await session.commitTransaction()
} catch (error) {
    await session.abortTransaction()
    throw error
}
```

### 2. Rollback Automático
Si cualquier operación falla, todas las operaciones se revierten automáticamente.

## API Endpoints

### Crear Movimiento de Caja de Empleado
```http
POST /api/v1/employee-boxes/create-movement
Content-Type: application/json
Authorization: Bearer <token>

{
    "target": "target_entity_id",
    "source": "source_entity_id",
    "amount": 1000,
    "movement_type": "transfer",
    "description": "Transferencia entre cajas",
    "entity_type": "EmployeeBox"
}
```

### Respuesta Exitosa
```json
{
    "success": true,
    "message": "Movimiento de caja creado exitosamente.",
    "payload": {
        "_id": "movement_id",
        "target": "target_entity_id",
        "source": "source_entity_id",
        "amount": 1000,
        "movement_type": "transfer",
        "createdAt": "2024-01-01T00:00:00.000Z"
    }
}
```

### Respuesta de Error
```json
{
    "success": false,
    "message": "Saldo insuficiente en la entidad origen.",
    "code": "INSUFFICIENT_BALANCE"
}
```

## Códigos de Error

| Código | Descripción |
|--------|-------------|
| `INSUFFICIENT_PERMISSIONS` | Usuario no tiene permisos para realizar la operación |
| `BOX_ARCHIVED` | Una de las cajas está archivada |
| `INSUFFICIENT_BALANCE` | Saldo insuficiente en la entidad origen |
| `BOX_NOT_FOUND` | Una de las entidades especificadas no existe |
| `VALIDATION_ERROR` | Error de validación en los datos |

## Monitoreo y Auditoría

### 1. Logs de Movimientos
Todos los movimientos se registran con:
- Usuario que realizó la operación
- Timestamp de la operación
- Detalles completos del movimiento

### 2. Historial de Transferencias
```javascript
// Obtener movimientos de una caja
GET /api/v1/employee-boxes/get-movements/:box_id

// Filtros disponibles
{
    start_date: "2024-01-01",
    end_date: "2024-12-31",
    movement_type: "transfer",
    min_amount: 100,
    max_amount: 1000
}
```

### 3. Reportes
- Total de transferencias por período
- Balance neto de movimientos
- Estadísticas por tipo de entidad

## Mejores Prácticas

### 1. Validaciones Frontend
- Validar saldo antes de enviar la petición
- Mostrar errores específicos al usuario
- Confirmar operaciones importantes

### 2. Validaciones Backend
- Siempre validar permisos
- Verificar estado de entidades
- Usar transacciones para operaciones críticas

### 3. UX/UI
- Mostrar saldos en tiempo real
- Agrupar entidades por categoría
- Proporcionar feedback inmediato

### 4. Seguridad
- Validar tokens de autenticación
- Verificar permisos en cada operación
- Registrar todas las operaciones para auditoría

## Troubleshooting

### Problemas Comunes

1. **Error de permisos**
   - Verificar tipo de usuario
   - Confirmar asignación de caja

2. **Saldo insuficiente**
   - Verificar balance actual
   - Revisar movimientos pendientes

3. **Entidad no encontrada**
   - Verificar que la entidad existe
   - Confirmar que no está archivada

4. **Error de transacción**
   - Revisar logs del servidor
   - Verificar conectividad de base de datos

### Debugging

```javascript
// Habilitar logs detallados
console.log('Movement Data:', movementData)
console.log('Source Entity:', sourceEntity)
console.log('Target Entity:', targetEntity)
console.log('User Permissions:', userPermissions)
```

## Conclusión

El sistema de transferencias de cajas de empleados proporciona una solución robusta y segura para manejar movimientos de dinero entre diferentes entidades financieras. La arquitectura modular permite fácil extensión y mantenimiento, mientras que las validaciones de seguridad garantizan la integridad de los datos.

