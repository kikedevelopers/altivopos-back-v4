const idMapper = require('../utils/id-mapper');

/**
 * Mapper para transformar Product (V3) → Product (V4)
 */

class ProductMapper {
    /**
     * Transforma un documento de Product V3 a V4
     */
    transform(productDoc) {
        if (!productDoc) return null;

        // Transformar stock de número simple a objeto
        const stock = {
            quantity: productDoc.stock_quantity || 0,
            min_stock: productDoc.min_stock || 0,
            max_stock: productDoc.max_stock || null
        };

        // Mapear categoría si existe
        let category = null;
        if (productDoc.category) {
            category = idMapper.get('Category', productDoc.category.toString());
        }

        // Mapear proveedor si existe
        let provider = null;
        if (productDoc.provider) {
            provider = idMapper.get('Provider', productDoc.provider.toString());
        }

        // Mapear empaque si existe
        let packaging = null;
        if (productDoc.packaging) {
            packaging = idMapper.get('Packaging', productDoc.packaging.toString());
        }

        return {
            _id: productDoc._id,
            company: productDoc.company,
            name: productDoc.name || '',
            description: productDoc.description || '',
            sku: productDoc.sku || '',
            barcode: productDoc.barcode || '',
            
            // Precios (mantener estructura)
            prices: productDoc.prices || [],
            cost: productDoc.cost || 0,
            
            // Stock transformado
            stock: stock,
            
            // Referencias mapeadas
            category: category,
            provider: provider,
            packaging: packaging,
            
            // Campos nuevos en V4
            variant_recipes: [], // Inicializar vacío
            sell_out_of_stock: productDoc.sell_out_of_stock || false,
            
            // Tipo de producto
            product_type: productDoc.isCompound ? 'compound' : 'simple',
            
            // Imágenes
            images: productDoc.images || [],
            
            // Campos de auditoría
            created_by: productDoc.created_by || null,
            isArchived: productDoc.isArchived || false,
            createdAt: productDoc.createdAt || new Date(),
            updatedAt: new Date()
        };
    }

    /**
     * Valida que el documento transformado sea válido
     */
    validate(transformedDoc) {
        const errors = [];

        if (!transformedDoc.name) {
            errors.push('El nombre del producto es requerido');
        }

        if (!transformedDoc.company) {
            errors.push('La empresa es requerida');
        }

        if (transformedDoc.prices && transformedDoc.prices.length === 0) {
            errors.push('El producto debe tener al menos un precio');
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }
}

module.exports = new ProductMapper();