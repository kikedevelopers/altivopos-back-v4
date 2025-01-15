module.exports = class ValidateProduct {
    constructor(){
        this.isValidObjectId = require('mongoose').isValidObjectId
        this.lodash = require('lodash')
        this.HttpError = require('../../../classes/HttpError')
    }

    round(value){
        return this.lodash.round(value, 2)
    }

    schema(){
        const { z } = require('zod')
        return z.object({
            name: z.string({ required_error: "El nombre del producto es requerido." }).trim().min(2, { message: "El nombre del producto es requerido." }),
            description: z.string().trim().optional(),
            stock: z
                .string()
                .transform((val) => Number( val.trim() ))
                .refine(val => !isNaN(val), { message: "El stock debe ser un valor numérico." })
                .refine(val => val >= 0, { message: "El stock debe ser mayor o igual a 0." })
                .default("0"),
            min_stock: z
                .string()
                .transform((val) => Number( val.trim() ))
                .refine(val => !isNaN(val), { message: "El stock mínimo debe ser un valor numérico." })
                .refine(val => val >= 0, { message: "El stock mínimo debe ser mayor o igual a 0." })
                .default("0"),
            skucode: z.string().trim().optional(),
            barcode: z.string().trim().optional(),
            cost: z
                .string()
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
            recipe: z
                .string()
                .transform((val) => {
                    const fixedJSON = val.replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3');
                    return JSON.parse( fixedJSON.trim() )
                })
                .refine(Array.isArray, { message: "El valor prices no tiene un formato adecuado." })
                .default("[]"),
            isCompound: z
                .boolean()
                .optional(),
            
            company_id: z.any().refine((val) => this.isValidObjectId(val))
        })
        .superRefine(({ prices, cost }, ctx) => {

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

        })
        .transform((data) => ({...data, isCompound: (data.recipe.length >= 1)}))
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