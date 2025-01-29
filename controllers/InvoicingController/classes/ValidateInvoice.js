module.exports = class ValidateInvoice {
    constructor() {
        this.isValidObjectId = require('mongoose').isValidObjectId
    }

    baseSchema(props){
        const { extend, pick } = (props || {})
        const { z } = require('zod')

        let schema = z.object({

            invoice_lines: z.array(z.object({
                item_id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del producto no es válido.' }),
                name: z.string({ message: "El nombre del producto es requerido." }).trim().min(3, { message: "El nombre del producto es requerido." }),
                cost: z.number({ message: "El costo del producto es requerido." }).gt(0, { message: "El costo del producto es requerido." }),
                sale_price: z.number({ message: "El precio de venta del producto es requerido." }).gt(0, { message: "El precio de venta del producto es requerido." }),
                profit: z.number({ message: "La ganancia del producto es requerido." }).gt(0, { message: "La ganancia del producto es requerido." }),
                margin: z.number({ message: "El margen del producto es requerido." }).gt(0, { message: "El margen del producto es requerido." }),
                invoiced_quantity: z.number({ message: "La cantidad facturada del producto es requerido." }).gt(0, { message: "La cantidad facturada del producto es requerido." }),
                item_totals: z.object({
                    cost: z.number({ message: "El costo total del producto es requerido." }).gt(0, { message: "El costo total del producto es requerido." }),
                    sale_price: z.number({ message: "El precio de venta total del producto es requerido." }).gt(0, { message: "El precio de venta total del producto es requerido." }),
                    profit: z.number({ message: "La ganancia total del producto es requerido." }).gt(0, { message: "La ganancia total del producto es requerido." }),
                    margin: z.number({ message: "El margen total del producto es requerido." }).gt(0, { message: "El margen total del producto es requerido." }),
                }),
            }, { message: "Un item de la factura no cuenta con el formato especificado." }), { message: "La factura debe contener al menos un producto." })
            .min(1, { message: "La factura debe contener al menos un producto." }),

            invoice_totals: z.object({
                payable_amount: z.number({ message: "El monto total de la factura es requerido." }).gt({ message: "El monto total de la factura es requerido." }),
                profit_invoice: z.number({ message: "La ganancia total de la factura es requerida." }).gt({ message: "La ganancia total de la factura es requerida." }),
                profit_margin_invoice: z.number({ message: "El margen total de la factura es requerida." }).gt({ message: "El margen total de la factura es requerida." }),
            }, { message: "Los totales de la factura son requeridos." }),

            company: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador de la empresa no es válido.' }),

            created_by: z.object({
                _id: z.any().refine((val) => this.isValidObjectId(val), { message: 'El identificador del usuario no es válido.' }),
                full_name: z.string({ message: "El nombre del usuario es requerido." }).trim().min(3, { message: "El nombre del usuario es requerido." }),
            }, { message: "Los datos del usuario son requeridos." }),
        })

        if( Boolean(pick) ){
            schema = schema.pick(pick)
        }

        if( Boolean(extend) ){
            schema = schema.extend(extend)
        }

        return schema
            .superRefine(({ invoice_lines }, ctx) => {

                invoice_lines.forEach((line, index) => {
                    const { cost, sale_price } = (line || {})
                    if (sale_price < cost) {
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `El precio de venta no puede ser inferior al precio de costo en el item ${(index+1)} de la lista.`,
                            path: ['cost', index, 'sale_price'],
                        });
                    }
                });

            })
            .transform((data) => {
                if( Boolean(pick) ){
                    if( pick['created_by'] === true ){
                        data.created_by = {
                            _id: data.created_by['_id'],
                            name: data.created_by['full_name']
                        }
                    }
                }else{
                    data.created_by = {
                        _id: data.created_by['_id'],
                        name: data.created_by['full_name']
                    }
                }
                return data
            })

    }
}