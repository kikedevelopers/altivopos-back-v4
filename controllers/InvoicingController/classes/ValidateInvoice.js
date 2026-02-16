module.exports = class ValidateInvoice {
    constructor() { }

    #isValidObjectId = require('mongoose').isValidObjectId

    schema(props) {
        const { extend, pick } = (props || {})
        const { z } = require('zod')

        let schema = z.object({
            customer: z.any().refine((value) => {
                return (this.#isValidObjectId(value) === true) || (value === null) || (value === undefined)
            }, { message: "El campo cliente no cuenta con el formato requerido." }).default(null),

            invoice_lines: z.array(z.object({
                item_id: z.any().refine((value) => (this.#isValidObjectId(value) === true), { message: "El identificador del item no es valido." }),
                name: z.string({ message: "El nombre del item no tiene un formato valido." }).trim().min(3, { message: "El nombre del item debe contener al menos 3 caracteres." }),
                cost: z.number({ message: "El costo de uno de los items no tiene un formato valido." }).min(0, { message: "El costo del item no puede ser negativo." }),
                total: z.number({ message: "El total del item no tiene un formato valido." }).min(0, { message: "El total del item no puede ser negativo." }),
                subtotal: z.number({ message: "El subtotal del item no tiene un formato valido." }).min(0, { message: "El subtotal del item no puede ser negativo." }),
                profit: z.number({ message: "La ganancia del item no tiene un formato valido." }),
                margin: z.number({ message: "El margen del item no tiene un formato valido." }),
                invoiced_quantity: z.number({ message: "La cantidad facturada no tiene un formato valido." }).refine((value) => (value > 0), { message: "La cantidad facturada debe ser superior a 0" }),
                observation: z.string({ message: "El campo observación no tiene un formato valido." }).trim().optional().default(""),
                
                recipe: z.array(
                    z.object({
                        _id: z.string({ message: "El ID del producto de receta es requerido." }),
                        name: z.string({ message: "El nombre del producto de receta es requerido." }),
                        items: z.array(z.object({
                            _id: z.string({ message: "El ID del producto de receta es requerido." }),
                            name: z.string({ message: "El nombre del producto de receta es requerido." })
                        })).optional().default([]),
                    })
                ).optional().default([]),

                item_totals: z.object({
                    cost: z.number({ message: "El costo total no tiene un formato valido." }).min(0, { message: "El costo total no puede ser negativo." }),
                    subtotal: z.number({ message: "El subtotal no tiene un formato valido." }).min(0, { message: "El subtotal no puede ser negativo." }),
                    total: z.number({ message: "El total no tiene un formato valido." }).min(0, { message: "El total no puede ser negativo." }),
                    profit: z.number({ message: "La ganancia total no tiene un formato valido." }),
                    margin: z.number({ message: "El margen total no tiene un formato valido." }),
                    discount: z.number({ message: "El descuento total no tiene un formato valido." }).optional().default(0)
                }, { message: "La información sobre los totales del item no tiene un formato valido." }),

                discount_totals: z.object({
                    base: z.number({ message: "El monto base sobre el que se realizo el descuento no tiene un formato valido." }).optional().default(0),
                    amount: z.number({ message: "El monto del descuento no tiene un formato valido." }).optional().default(0),
                    percentage: z.number({ message: "El porcentaje del descuento no tiene un formato valido." }).optional().default(0),
                    total_discount: z.number({ message: "El total con descuento no tiene un formato valido." }).optional().default(0),
                },{ message: "La información sobre los descuentos del item no tiene un formato valido." }).optional().default({}),

                pos_config: z.object({
                    price_mode: z.enum(["list", "custom"], { message: "El modo de precio seleccionado sobre el item es requerido." }),
                    price_position: z.number({ message: "La posición de la lista sobre la que se selecciona un precio es requerida." }).refine((value) => (value >= 0 && value <= 2), { message: "La posición del precio no puede ser menor que 0 y mayor que 2" })
                }, { message: "Los metadatos de configuración del item no tienen un formato valido." })
            }).refine((line) => {
                // Validar que el total no sea menor al costo
                const cost = Number(line.cost || 0)
                const quantity = Number(line.invoiced_quantity || 0)
                const total = Number(line.item_totals?.total || 0)
                const minimum_total = cost * quantity
                
                // Si hay costo definido, validar que el total no sea menor
                if (cost > 0 && total < minimum_total) {
                    return false
                }
                return true
            }, { message: "El precio total de un producto no puede ser inferior a su costo." }), { message: "El campo lineas de factura no cuenta con el formato requerido." }).min(1, { message: "Debe añadir al menos un item a la factura." }),

            subtotal: z.number({ message: "El subtotal de la venta no tiene un formato valido." }).min(0, { message: "El subtotal de la venta no puede ser negativo." }),
            discount: z.number({ message: "El descuento de la venta no tiene un formato valido." }).optional().default(0),
            tip: z.number({ message: "La propina no tiene un formato valido." }).min(0, { message: "La propina no puede ser negativa." }).optional().default(0),
            total: z.number({ message: "El total de la venta no tiene un formato valido." }).min(0, { message: "El total de la venta no puede ser negativo." }),
            returned: z.number({ message: "El vuelto no tiene un formato válido." }).optional().default(0),
            observations: z.string({ message: "Las observaciones no tienen un formato válido." }).trim().max(500, { message: "Las observaciones no pueden exceder 500 caracteres." }).optional().default(""),
        })

        if (Boolean(pick)) {
            schema = schema.pick(pick)
        }

        if (Boolean(extend)) {
            schema = schema.extend(extend)
        }

        return schema

    }
}