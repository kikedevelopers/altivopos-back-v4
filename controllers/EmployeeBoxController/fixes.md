# Correcciones necesarias para GetBoxMovements.js

1. En el método `getMovements`, reemplazar:
```javascript
.populate('entity_id', 'name')
```
con:
```javascript
.populate([
    { path: 'target', select: 'name' },
    { path: 'source', select: 'name' }
])
```

2. En el método `buildQuery`, reemplazar:
```javascript
$or: [
    { entity_type: 'EmployeeBox', entity_id: box_id },
    { target: box_id },
    { source: box_id }
]
```
con:
```javascript
$or: [
    { target: box_id, target_entity: 'EmployeeBox' },
    { source: box_id, source_entity: 'EmployeeBox' }
]
```

Estas correcciones:
1. Eliminan las referencias al campo `entity_id` que ya no existe
2. Usan el nuevo esquema con `target`/`source` y sus respectivos `target_entity`/`source_entity`
3. Hacen populate de ambos campos (target y source) para obtener los nombres de las entidades relacionadas
