module.exports = class ValidateProduct {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.lodash = require('lodash')
        this.HttpError = require('../../../classes/HttpError')
    }

    round(value){
        return this.lodash.round(value, 2)
    }

    schema(props){
        const { pick=null } = (props || {})
        const { z } = require('zod')
        let schema = z.object({
            name: z.string({ required_error: "El nombre del producto es requerido." }).trim().min(2, { message: "El nombre del producto es requerido." }),
            description: z.string().trim().optional(),
            stock: z
                .string({ message: "El stock no tiene un formato valido." })
                .transform((val) => Number( val.trim() ))
                .refine(val => !isNaN(val), { message: "El stock debe ser un valor numérico." })
                .refine(val => val >= 0, { message: "El stock debe ser mayor o igual a 0." })
                .default("0"),
            min_stock: z
                .string({  message: "El stock mínimo no tiene un formato valido." })
                .transform((val) => Number( val.trim() ))
                .refine(val => !isNaN(val), { message: "El stock mínimo debe ser un valor numérico." })
                .refine(val => val >= 0, { message: "El stock mínimo debe ser mayor o igual a 0." })
                .default("0"),
            skucode: z.string({ message: "El código SKU no tiene un formato valido." }).trim().optional(),
            barcode: z.string({ message: "El código de barra no tiene un formato valido." }).trim().optional(),
            consecutive: z.number({ message: "El consecutivo es requerido." }).min(1, { message: "El consecutivo debe ser mayor a 0." }),
            cost: z
                .string({ message: "El costo no tiene un formato valido." })
                .transform((val) => Number( val.trim() ))
                .refine(val => !isNaN(val), { message: "El costo debe ser un valor numérico." })
                .refine(val => val >= 0, { message: "El costo debe ser mayor o igual a 0." })
                .default("0"),
            prices: z
                .string()
                .transform((val) => {
                    const fixedJSON = val.replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3');
                    return JSON.parse( fixedJSON.trim() )
                })
                .refine(Array.isArray, { message: "El valor prices no tiene un formato adecuado." })
                .refine(val => (val.length > 0), { message: "Debe ingresar al menos un precio de venta." })
                .default("[]"),
            recipes: z
                .string()
                .transform((val) => {
                    const fixedJSON = val.replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3');
                    return JSON.parse( fixedJSON.trim() )
                })
                .refine(Array.isArray, { message: "El valor recipes no tiene un formato adecuado." })
                .default("[]"),
            isCompound: z
                .boolean()
                .optional(),
            company_id: z.any().refine((val) => this.isValidObjectId(val))
        })

        if( Boolean(pick) === true ){
            schema = schema.pick(pick)
        }

        return schema
            .superRefine(({ prices, cost, recipes }, ctx) => {
                prices.forEach((price, index) => {
                    if (price.sale_price < cost) {
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `El precio de venta no puede ser inferior al precio de costo en el Precio-${(index+1)}.`,
                            path: ['prices', index, 'sale_price'],
                        });
                    }
                    price.sale_price = this.round(price.sale_price)
                    price.profit = this.round((price.sale_price - cost));
                    price.percentage = cost ? this.round(((price.profit/price.sale_price)*100)) : 0;
                });

                if( Array.isArray(recipes) && recipes.length >= 1 ){
                    recipes.forEach((recipe, index) => {
                        if ( this.isValidObjectId(recipe.item_id) === false ) {
                            ctx.addIssue({
                                code: z.ZodIssueCode.custom,
                                message: `El identificador del item no es valido en la posición ${(index+1)} de la lista de receta.`,
                                path: ['recipes', index, 'item_id'],
                            });
                        }
                        if ( typeof recipe.units !== 'number' || (recipe.units <= 0) ) {
                            ctx.addIssue({
                                code: z.ZodIssueCode.custom,
                                message: `Las unidades deben ser un valor numérico mayor a 0 en la posición ${(index+1)} de la lista de receta.`,
                                path: ['recipes', index, 'item_id'],
                            });
                        }
                    });
                }

            })
            .transform((data) => ({...data, isCompound: ((data?.recipes??[]).length >= 1)}))
    }

    validateSchema(payload){
        try {
            const result = this.schema().safeParse(payload)
            const { success, error, data } = result
            if( success === false ) throw new this.HttpError( error.issues.map(err => err.message).join(', ') , 400, 'VALIDATION_ERROR')
            return data
        } catch (error) {
            throw error
        }
    }
}