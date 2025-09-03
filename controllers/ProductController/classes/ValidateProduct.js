module.exports = class ValidateProduct {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.lodash = require('lodash')
        this.HttpError = require('../../../classes/HttpError')
    }

    round(value) {
        return this.lodash.round(value, 2)
    }

    schema(props) {
        const { pick = null, omit = null } = (props || {})
        const { z } = require('zod')
        let schema = z.object({
            name: z.string({ required_error: "El nombre del producto es requerido." }).trim().min(2, { message: "El nombre del producto es requerido." }),
            description: z.string().trim().optional(),
            stock: z
                .number({ message: "El stock no tiene un formato valido." })
                .default(0)
                .optional(),
            min_stock: z
                .number({ message: "El stock mínimo no tiene un formato valido." })
                .default(0)
                .optional(),
            skucode: z.string({ message: "El código SKU no tiene un formato valido." }).trim().optional(),
            barcode: z.string({ message: "El código de barra no tiene un formato valido." }).trim().optional(),
            consecutive: z.number({ message: "El consecutivo es requerido." }).min(1, { message: "El consecutivo debe ser mayor a 0." }),
            category: z.any().refine((val) => this.isValidObjectId(val), { message: "El identificador de la categoría no tiene un formato valido." }).optional(),
            packaging: z.any().refine((val) => this.isValidObjectId(val), { message: "El identificador del empaque no tiene un formato valido." }).optional(),
            cost: z
                .number({ message: "El costo no tiene un formato valido." })
                .min(0, { message: "El costo no puede ser menor a 0." })
                .default(0),
            prices: z
                .array(z.object({
                    sale_price: z
                        .number({ message: "El precio de venta no tiene un formato valido." })
                        .gt(0, { message: "El precio de venta debe ser mayor a 0." })
                        .default(0),
                    profit: z
                        .number({ message: "El beneficio no tiene un formato valido." })
                        .default(0),
                    percentage: z
                        .number({ message: "El porcentaje no tiene un formato valido." })
                        .default(0),
                }))
                .min(1, { message: "Debe ingresar al menos un precio de venta." })
                .default([]),
            recipes: z
                .array(z.object({
                    units: z
                        .number({ message: "Las unidades no tiene un formato valido." })
                        .min(0, { message: "Las unidades no puede ser menor a 0." }),
                    item_id: z
                        .any()
                        .refine((val) => this.isValidObjectId(val), { message: "El identificador del producto en la receta no es valido." })
                }))
                .default([])
                .optional(),
            variant_recipes: z
                .array(z.object({
                    name: z.string({ message: "El nombre de la variante es requerido." })
                        .trim()
                        .min(2, { message: "El nombre de la variante debe tener al menos 2 caracteres." }),
                    items: z.array(z.any().refine((val) => this.isValidObjectId(val), { 
                        message: "Uno o más IDs de productos en la variante no son válidos." 
                    }))
                        .default([])
                        .optional()
                }))
                .default([])
                .optional(),
            isCompound: z
                .boolean({ message: "El tipo de producto (simple, compuesto) es requerido para continuar con el registro del producto." }),
            sell_out_of_stock: z
                .boolean({ message: "El campo vender sin inventario debe ser booleano." })
                .default(true)
                .optional(),
            files: z
                .array(z.object({
                    base64: z.string({ message: "El archivo no tiene un formato valido." }).trim().base64({ message: "El archivo no tiene un formato valido." }),
                    filename: z.string({ message: "El nombre del archivo es requerido." }).trim(),
                    file_mime: z.string({ message: "El tipo de archivo es requerido." }).trim().refine((value) => ["image/png", "image/jpeg", "image/jpg"].includes(value), { message: "El tipo de archivo no es valido." }),
                }))
                .min(0)
                .max(5, { message: "No puedes añadir mas de 5 imágenes por producto." })
                .default([])
                .optional(),
            company_id: z.any().refine((val) => this.isValidObjectId(val))
        })

        if (Boolean(pick) === true) { // Selecciona los campos que quiero validar
            schema = schema.pick(pick)
        }

        if (Boolean(omit) === true) { // Omite los campos que no quiero validar
            schema = schema.omit(omit)
        }

        return schema
            .superRefine(({ prices, cost, isCompound, recipes }, ctx) => {
                prices.forEach((price, index) => {
                    if (price.sale_price < cost) {
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `El precio de venta no puede ser inferior al precio de costo en el Precio-${(index + 1)}.`,
                            path: ['prices', index, 'sale_price'],
                        });
                    }
                    price.sale_price = this.round(price.sale_price)
                    price.profit = this.round((price.sale_price - cost));
                    price.percentage = cost ? this.round(((price.profit / price.sale_price) * 100)) : 0;
                });

                if (typeof isCompound !== 'boolean') {
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `No fue posible identificar el tipo del producto, selecciona si es compuesto o simple.`,
                        path: ['isCompound'],
                    });
                }

                // Si NO es compuesto, el costo debe ser > 0
                if (isCompound === false && !(typeof cost === 'number' && cost > 0)) {
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `El costo debe ser mayor a 0 para productos simples.`,
                        path: ['cost'],
                    });
                }

                if (isCompound === true) {
                    const valid_recipes = (recipes ?? []).filter((recipe) => (Boolean(recipe?.item_id) === true) && (Boolean(recipe?.units) === true))
                    if (((valid_recipes?.length ?? 0) <= 0)) {
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `No se encontró una receta valida para continuar el proceso.`,
                            path: ['recipes'],
                        });
                    }

                    recipes.forEach((recipe, index) => {
                        if (this.isValidObjectId(recipe.item_id) === false) {
                            ctx.addIssue({
                                code: z.ZodIssueCode.custom,
                                message: `El identificador del item no es valido en la posición ${(index + 1)} de la lista de receta.`,
                                path: ['recipes', index, 'item_id'],
                            });
                        }
                        if (typeof recipe.units !== 'number' || (recipe.units <= 0)) {
                            ctx.addIssue({
                                code: z.ZodIssueCode.custom,
                                message: `Las unidades deben ser un valor numérico mayor a 0 en la posición ${(index + 1)} de la lista de receta.`,
                                path: ['recipes', index, 'item_id'],
                            });
                        }
                    });

                }

            })
            .transform((data) => {
                if (data.isCompound === false) {
                    data.recipes = []
                }
                if (data.isCompound === true) {
                    data.recipes = data.recipes?.filter((recipe) => (Boolean(recipe?.item_id) === true) && (Boolean(recipe?.units) === true))
                }

                if (Array.isArray(data.variant_recipes)) {
                    data.variant_recipes = data.variant_recipes
                        .filter(variant => variant.name && typeof variant.name === 'string' && variant.name.trim().length >= 2)
                        .map(variant => ({
                            ...variant,
                            name: variant.name.trim()
                        }));
                }
                return data
            })
    }

    validateSchema(payload, config) {
        try {
            const result = this.schema(config).safeParse(payload)
            const { success, error, data } = result
            if (success === false) throw new this.HttpError(error.issues.map(err => err.message).join(', '), 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}