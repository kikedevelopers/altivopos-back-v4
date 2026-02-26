const mongoose = require('mongoose');
const dayjs = require('dayjs');

// Modelos
const Invoice = require('../../database/models/Invoices');
const InvoiceLine = require('../../database/models/InvoiceLines');
const InvoicePayment = require('../../database/models/InvoicePayments');
const Product = require('../../database/models/Product');
const Customer = require('../../database/models/Customer');
const Movement = require('../../database/models/Movement');
const Redis = require('../../classes/Redis');

// Clases de utilidad
const HttpError = require('../../classes/HttpError');

/**
 * Controlador para edición de facturas tipo remisión
 * Maneja la edición, anulación y archivado de facturas con gestión completa de inventario y movimientos financieros
 */
class EditRemission {

    /**
     * Valida si una factura puede ser editada
     * @param {string} invoiceId - ID de la factura
     * @param {string} companyId - ID de la empresa
     * @returns {Promise<Object>} - Factura validada
     */
    static async validateEdit(invoiceId, companyId) {
        // Validar ObjectIds
        if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
            throw new HttpError('ID de factura inválido', 400, 'INVALID_INVOICE_ID');
        }
        if (!mongoose.Types.ObjectId.isValid(companyId)) {
            throw new HttpError('ID de empresa inválido', 400, 'INVALID_COMPANY_ID');
        }

        // Buscar la factura con información de crédito y pagos
        const invoice = await Invoice.findOne({
            _id: invoiceId,
            company: companyId,
            invoice_type: 'remission',
            isArchived: false
        }).populate('invoice_payments');

        if (!invoice) {
            throw new HttpError('Factura no encontrada o no es de tipo remisión', 404, 'INVOICE_NOT_FOUND');
        }

        const today = dayjs().startOf('day');
        
        // Determinar qué fecha validar según el tipo de venta
        const isCredit = invoice.credit_info?.is_credit === true;
        
        if (isCredit) {
            // Para ventas a crédito: validar por fecha de creación de la factura
            const invoiceDate = dayjs(invoice.createdAt).startOf('day');
            if (!invoiceDate.isSame(today)) {
                throw new HttpError('Solo se pueden editar facturas creadas el día de hoy', 400, 'INVALID_DATE');
            }
        } else {
            // Para ventas en efectivo/consignación: validar por fecha del pago
            if (!invoice.invoice_payments || invoice.invoice_payments.length === 0) {
                throw new HttpError('No se encontraron pagos para esta factura', 400, 'NO_PAYMENTS');
            }
            
            // Obtener la fecha del primer pago (o el más reciente)
            const paymentDate = dayjs(invoice.invoice_payments[0].createdAt).startOf('day');
            
            if (!paymentDate.isSame(today)) {
                throw new HttpError('Solo se pueden editar facturas con pagos registrados el día de hoy', 400, 'INVALID_PAYMENT_DATE');
            }
        }

        return invoice;
    }

    /**
     * Obtiene los detalles de una factura para edición
     * @param {string} invoiceId - ID de la factura
     * @param {string} companyId - ID de la empresa
     * @returns {Promise<Object>} - Detalles de la factura con líneas pobladas
     */
    static async getRemissionForEdit(invoiceId, companyId) {
        try {
            // Validar que se puede editar
            await this.validateEdit(invoiceId, companyId);
            
            // Obtener factura con líneas pobladas
            const invoiceWithLines = await Invoice.findById(invoiceId)
                .populate({
                    path: 'invoice_lines',
                    populate: {
                        path: 'item_id',
                        select: 'name sku stock cost sale_prices'
                    }
                })
                .populate('customer', 'name balance document_number')
                .populate('created_by', 'name')
                .lean();

            if (!invoiceWithLines) {
                throw new HttpError('Factura no encontrada', 404, 'INVOICE_NOT_FOUND');
            }

            return {
                success: true,
                data: invoiceWithLines,
                canEdit: true
            };
            
        } catch (error) {
            return {
                success: false,
                message: error.message,
                canEdit: false
            };
        }
    }

    /**
     * Edita una factura tipo remisión
     * @param {Object} payload - Datos para la edición
     * @returns {Promise<Object>} - Resultado de la edición
     */
    static async editRemission(payload) {
        const { 
            invoice_id, 
            company_id, 
            user_id, 
            user_name, 
            invoice_lines = [], 
            observations = "",
            customer_id = null,
            customer = null // Aceptar también 'customer' del frontend
        } = payload;
        
        // Usar customer_id o customer según lo que venga del frontend
        const finalCustomerId = customer_id || customer;

        // Iniciar transacción
        const session = await mongoose.startSession();
        session.startTransaction();
        
        try {
            // Validar factura
            const invoice = await this.validateEdit(invoice_id, company_id);
            
            // Obtener líneas actuales con productos poblados
            const currentLines = await InvoiceLine.find({
                _id: { $in: invoice.invoice_lines }
            }).populate('item_id').session(session);

            // Calcular diferencias de inventario
            const inventoryDifferences = await this.calculateInventoryDifferences(
                currentLines, 
                invoice_lines
            );

            // Actualizar inventario
            await this.updateInventory(inventoryDifferences, session);

            // Eliminar líneas actuales
            await InvoiceLine.deleteMany({
                _id: { $in: invoice.invoice_lines }
            }, { session });

            // Crear nuevas líneas
            const newLines = await this.createInvoiceLines(
                invoice_lines, 
                invoice_id, 
                company_id, 
                session
            );

            // Calcular nuevos totales
            const totals = this.calculateTotals(invoice_lines);
            console.log(`📊 Totales calculados - Subtotal: ${totals.subtotal}, Total: ${totals.total}`);
            console.log(`📊 Total anterior de la factura: ${invoice.total}`);

            // Actualizar pagos existentes si cambió el total
            console.log(`🔄 Iniciando actualización de pagos...`);
            await this.updateInvoicePayments(
                invoice_id,
                invoice.total,
                totals.total,
                company_id,
                session
            );
            console.log(`✅ Actualización de pagos completada`);

            // Manejar cambio de customer
            const oldCustomerId = invoice.customer ? invoice.customer.toString() : null;
            const newCustomerId = finalCustomerId ? finalCustomerId.toString() : null;
            const customerChanged = oldCustomerId !== newCustomerId;
            
            // Si cambió el customer, revertir balance del customer anterior
            if (oldCustomerId && customerChanged) {
                await this.updateCustomerBalance(
                    oldCustomerId,
                    -invoice.total, // Revertir el total anterior
                    user_id,
                    user_name,
                    company_id,
                    session,
                    invoice_id
                );
            }
            
            // Si hay nuevo customer, aplicar el nuevo total
            if (newCustomerId && customerChanged) {
                await this.updateCustomerBalance(
                    newCustomerId,
                    totals.total, // Aplicar el nuevo total
                    user_id,
                    user_name,
                    company_id,
                    session,
                    invoice_id
                );
            }
            
            // Si el customer no cambió pero sí el total, actualizar la diferencia
            if (!customerChanged && oldCustomerId) {
                const balanceDifference = totals.total - invoice.total;
                if (balanceDifference !== 0) {
                    await this.updateCustomerBalance(
                        oldCustomerId,
                        balanceDifference,
                        user_id,
                        user_name,
                        company_id,
                        session,
                        invoice_id
                    );
                }
            }

            // Calcular el nuevo balance basado en el total y los pagos
            const totalPayments = await this.calculateTotalPayments(invoice_id, session);
            const newBalance = totals.total - totalPayments;

            // Actualizar la factura
            const updatedInvoice = await Invoice.findByIdAndUpdate(
                invoice_id,
                {
                    invoice_lines: newLines.map(line => line._id),
                    subtotal: totals.subtotal,
                    total: totals.total,
                    balance: newBalance,
                    observations: observations,
                    customer: finalCustomerId || null,
                    edit_by: {
                        _id: user_id,
                        name: user_name,
                        edited_at: new Date(),
                    },
                    updatedAt: new Date()
                },
                { new: true, session }
            ).populate('customer', 'name balance');

            // Registrar movimiento de edición
            const totalDifference = totals.total - invoice.total;
            await this.registerEditMovement(
                invoice_id,
                totalDifference,
                user_id,
                user_name,
                company_id,
                session
            );

            await session.commitTransaction();

            await Redis.delete(`invoice_data_${company_id}:${invoice_id}`)

            return {
                success: true,
                message: 'Factura editada exitosamente',
                data: updatedInvoice
            };

        } catch (error) {
            await session.abortTransaction();
            throw error;
        } finally {
            session.endSession();
        }
    }


    /**
     * Archiva o desarchivar una factura
     * Cuando se archiva: devuelve productos al inventario y balance al cliente
     * Cuando se desarchivar: quita productos del inventario y balance del cliente
     * @param {Object} payload - Datos para el archivado
     * @returns {Promise<Object>} - Resultado del archivado
     */
    static async archiveRemission(payload) {
        const { invoice_id, company_id, user_id, user_name, reason = "" } = payload;

        const session = await mongoose.startSession();
        session.startTransaction();

        try {
            // Validar IDs
            if (!mongoose.Types.ObjectId.isValid(invoice_id)) {
                throw new HttpError('ID de factura inválido', 400, 'INVALID_INVOICE_ID');
            }

            const invoice = await Invoice.findOne({
                _id: invoice_id,
                company: company_id,
                invoice_type: 'remission'
            }).session(session);

            if (!invoice) {
                throw new HttpError('Factura no encontrada', 404, 'INVOICE_NOT_FOUND');
            }

            // Determinar nueva acción
            const willBeArchived = !invoice.isArchived;
            
            // Obtener líneas de la factura
            const invoiceLines = await InvoiceLine.find({
                _id: { $in: invoice.invoice_lines }
            }).populate('item_id').session(session);

            if (willBeArchived) {
                // ARCHIVAR: Devolver productos al inventario y balance al cliente
                
                // Devolver productos al inventario
                const restore = new Map();
                for (const line of invoiceLines) {
                    const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0;
                    if (!line?.item_id || qty <= 0) continue;

                    if (line.item_id.isCompound === true && Array.isArray(line.item_id.recipes) && line.item_id.recipes.length > 0) {
                        for (const r of line.item_id.recipes) {
                            const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0;
                            const need = units * qty;
                            if (need > 0) {
                                const key = String(r.item_id);
                                restore.set(key, (restore.get(key) || 0) + need);
                            }
                        }
                    } else {
                        const key = String(line.item_id._id);
                        restore.set(key, (restore.get(key) || 0) + qty);
                    }
                }

                if (restore.size > 0) {
                    const ops = [...restore.entries()].map(([pid, amount]) => ({
                        updateOne: {
                            filter: { _id: pid, company: company_id },
                            update: { $inc: { stock: amount } }
                        }
                    }));
                    await Product.bulkWrite(ops, { session, ordered: true });
                }
                
                // Si hay cliente, devolver el total al balance
                if (invoice.customer && invoice.total > 0) {
                    await this.updateCustomerBalance(
                        invoice.customer,
                        invoice.total, // Devolver el total completo
                        user_id,
                        user_name,
                        company_id,
                        session,
                        invoice_id
                    );
                }

                // Archivar todos los pagos de la factura
                await InvoicePayment.updateMany(
                    {
                        invoice_id: invoice_id,
                        company: company_id
                    },
                    {
                        isArchived: true,
                        updatedAt: new Date()
                    },
                    { session }
                );

                // Archivar todas las líneas de la factura
                await InvoiceLine.updateMany(
                    {
                        invoice_id: invoice_id,
                        company: company_id
                    },
                    {
                        isArchived: true,
                        updatedAt: new Date()
                    },
                    { session }
                );

                // Actualizar observaciones con razón de archivado
                const newObservations = reason 
                    ? `${invoice.observations}\n[ARCHIVADA] ${reason}`.trim()
                    : invoice.observations;

                // Registrar movimiento de archivado
                await this.registerArchiveMovement(
                    invoice_id,
                    invoice.total,
                    'archive',
                    reason,
                    user_id,
                    user_name,
                    company_id,
                    session
                );

                var updatedInvoice = await Invoice.findByIdAndUpdate(
                    invoice_id,
                    { 
                        isArchived: true,
                        observations: newObservations,
                        updatedAt: new Date()
                    },
                    { new: true, session }
                );

            } else {
                // DESARCHIVAR: Quitar productos del inventario y balance del cliente
                
                // Quitar productos del inventario
                const consume = new Map();
                for (const line of invoiceLines) {
                    const qty = typeof line.invoiced_quantity === 'number' && line.invoiced_quantity > 0 ? line.invoiced_quantity : 0;
                    if (!line?.item_id || qty <= 0) continue;

                    if (line.item_id.isCompound === true && Array.isArray(line.item_id.recipes) && line.item_id.recipes.length > 0) {
                        for (const r of line.item_id.recipes) {
                            const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0;
                            const need = units * qty;
                            if (need > 0) {
                                const key = String(r.item_id);
                                consume.set(key, (consume.get(key) || 0) + need);
                            }
                        }
                    } else {
                        const key = String(line.item_id._id);
                        consume.set(key, (consume.get(key) || 0) + qty);
                    }
                }

                if (consume.size > 0) {
                    const ops = [...consume.entries()].map(([pid, amount]) => ({
                        updateOne: {
                            filter: { _id: pid, company: company_id },
                            update: { $inc: { stock: -amount } }
                        }
                    }));
                    await Product.bulkWrite(ops, { session, ordered: true });
                }
                
                // Si hay cliente, quitar el total del balance
                if (invoice.customer && invoice.total > 0) {
                    await this.updateCustomerBalance(
                        invoice.customer,
                        -invoice.total, // Quitar el total del balance
                        user_id,
                        user_name,
                        company_id,
                        session,
                        invoice_id
                    );
                }

                // Desarchivar todos los pagos de la factura
                await InvoicePayment.updateMany(
                    {
                        invoice_id: invoice_id,
                        company: company_id
                    },
                    {
                        isArchived: false,
                        updatedAt: new Date()
                    },
                    { session }
                );

                // Desarchivar todas las líneas de la factura
                await InvoiceLine.updateMany(
                    {
                        invoice_id: invoice_id,
                        company: company_id
                    },
                    {
                        isArchived: false,
                        updatedAt: new Date()
                    },
                    { session }
                );

                // Registrar movimiento de desarchivado
                await this.registerArchiveMovement(
                    invoice_id,
                    invoice.total,
                    'unarchive',
                    'Factura desarchivada',
                    user_id,
                    user_name,
                    company_id,
                    session
                );

                var updatedInvoice = await Invoice.findByIdAndUpdate(
                    invoice_id,
                    { 
                        isArchived: false,
                        updatedAt: new Date()
                    },
                    { new: true, session }
                );
            }

            await session.commitTransaction();

            return {
                success: true,
                message: willBeArchived ? 'Factura archivada exitosamente' : 'Factura desarchivada exitosamente',
                data: updatedInvoice
            };

        } catch (error) {
            await session.abortTransaction();
            throw error;
        } finally {
            session.endSession();
        }
    }

    /**
     * Calcula las diferencias de inventario entre líneas actuales y nuevas
     * @param {Array} currentLines - Líneas actuales
     * @param {Array} newLines - Nuevas líneas
     * @returns {Array} - Diferencias de inventario
     */
    static async calculateInventoryDifferences(currentLines, newLines) {
        const differences = [];
        
        // Mapear productos actuales
        const currentProductMap = new Map();
        currentLines.forEach(line => {
            const key = line.item_id._id.toString();
            currentProductMap.set(key, (currentProductMap.get(key) || 0) + line.invoiced_quantity);
        });

        // Mapear nuevos productos
        const newProductMap = new Map();
        newLines.forEach(line => {
            // El frontend envía item_id, no product_id
            const key = (line.item_id || line.product_id).toString();
            newProductMap.set(key, (newProductMap.get(key) || 0) + line.invoiced_quantity);
        });

        // Calcular diferencias
        const allProductIds = new Set([...currentProductMap.keys(), ...newProductMap.keys()]);
        
        for (const productId of allProductIds) {
            const currentQty = currentProductMap.get(productId) || 0;
            const newQty = newProductMap.get(productId) || 0;
            const difference = currentQty - newQty; // Positivo = devolver al stock, Negativo = quitar del stock
            
            if (difference !== 0) {
                differences.push({
                    product_id: productId,
                    quantity: difference
                });
            }
        }

        return differences;
    }

    /**
     * Actualiza el inventario basado en las diferencias
     * @param {Array} differences - Diferencias de inventario
     * @param {Object} session - Sesión de MongoDB
     */
    static async updateInventory(differences, session) {
        if (!Array.isArray(differences) || differences.length === 0) return;

        const ids = [...new Set(differences.map(d => String(d.product_id)))]
        const products = await Product.find({
            _id: { $in: ids }
        }).select({ _id: 1, isCompound: 1, recipes: 1 }).lean().session(session)

        const prodMap = new Map(products.map(p => [String(p._id), p]))

        const opsMap = new Map() // product_id => qty
        for (const diff of differences) {
            const prod = prodMap.get(String(diff.product_id))
            const qty = typeof diff.quantity === 'number' ? diff.quantity : 0
            if (!prod || qty === 0) continue

            if (prod.isCompound === true && Array.isArray(prod.recipes) && prod.recipes.length > 0) {
                for (const r of prod.recipes) {
                    const units = typeof r.units === 'number' && r.units > 0 ? r.units : 0
                    const need = units * qty
                    if (need !== 0) {
                        const key = String(r.item_id)
                        opsMap.set(key, (opsMap.get(key) || 0) + need)
                    }
                }
            } else {
                const key = String(diff.product_id)
                opsMap.set(key, (opsMap.get(key) || 0) + qty)
            }
        }

        if (opsMap.size > 0) {
            const ops = [...opsMap.entries()].map(([pid, amount]) => ({
                updateOne: {
                    filter: { _id: pid },
                    update: { $inc: { stock: amount } }
                }
            }))
            await Product.bulkWrite(ops, { session, ordered: true })
        }
    }

    /**
     * Crea las nuevas líneas de factura
     * @param {Array} linesData - Datos de las líneas
     * @param {string} invoiceId - ID de la factura
     * @param {string} companyId - ID de la empresa
     * @param {Object} session - Sesión de MongoDB
     * @returns {Array} - Líneas creadas
     */
    static async createInvoiceLines(linesData, invoiceId, companyId, session) {
        const lines = [];
        
        for (const lineData of linesData) {
            const line = new InvoiceLine({
                invoice_id: invoiceId,
                item_id: lineData.item_id || lineData.product_id,
                name: lineData.name || lineData.product_name || 'Producto',
                cost: lineData.cost,
                total: lineData.total,
                subtotal: lineData.subtotal,
                profit: lineData.profit,
                margin: lineData.margin,
                invoiced_quantity: lineData.invoiced_quantity,
                observation: lineData.observation || '',
                recipe: [],
                item_totals: {
                    cost: lineData.item_totals?.cost || (lineData.cost * lineData.invoiced_quantity),
                    subtotal: lineData.item_totals?.subtotal || lineData.subtotal,
                    total: lineData.item_totals?.total || lineData.total,
                    discount: lineData.item_totals?.discount || 0,
                    profit: lineData.item_totals?.profit || lineData.profit,
                    margin: lineData.item_totals?.margin || lineData.margin
                },
                discount_totals: {
                    base: lineData.discount_totals?.base || lineData.subtotal,
                    amount: lineData.discount_totals?.amount || 0,
                    percentage: lineData.discount_totals?.percentage || 0,
                    total_discount: lineData.discount_totals?.total_discount || lineData.subtotal
                },
                pos_config: {
                    price_mode: lineData.pos_config?.price_mode || 'list',
                    price_position: lineData.pos_config?.price_position || 0
                },
                company: companyId
            });

            const savedLine = await line.save({ session });
            lines.push(savedLine);
        }

        return lines;
    }

    /**
     * Calcula los totales de la factura
     * @param {Array} lines - Líneas de la factura
     * @returns {Object} - Totales calculados
     */
    static calculateTotals(lines) {
        let subtotal = 0;
        let total = 0;

        lines.forEach(line => {
            // Usar item_totals si está disponible, sino usar el valor unitario multiplicado por cantidad
            if (line.item_totals) {
                subtotal += line.item_totals.subtotal || 0;
                total += line.item_totals.total || 0;
            } else {
                const lineSubtotal = (line.subtotal || 0) * (line.invoiced_quantity || 1);
                const lineTotal = (line.total || 0) * (line.invoiced_quantity || 1);
                subtotal += lineSubtotal;
                total += lineTotal;
            }
        });

        return { subtotal, total, discount: 0 };
    }

    /**
     * Actualiza el balance del cliente
     * @param {string} customerId - ID del cliente
     * @param {number} amount - Cantidad a agregar/quitar del balance
     * @param {string} userId - ID del usuario
     * @param {string} userName - Nombre del usuario
     * @param {string} companyId - ID de la empresa
     * @param {Object} session - Sesión de MongoDB
     */
    static async updateCustomerBalance(customerId, amount, userId, userName, companyId, session, invoiceId = null) {
        if (amount === 0) return;

        // Actualizar balance del cliente directamente
        await Customer.findByIdAndUpdate(
            customerId,
            { $inc: { balance: amount } },
            { session }
        );

        // Registrar movimiento del balance del cliente
        if (invoiceId) {
            const movement = new Movement({
                target: customerId,
                target_entity: 'Customer',
                source: invoiceId,
                source_entity: 'Invoice',
                movement_type: 'sale_payment',
                amount: Math.abs(amount),
                company: companyId,
                created_by: {
                    _id: userId,
                    name: userName
                }
            });

            await movement.save({ session });
        }
    }

    /**
     * Registra un movimiento de edición de factura
     */
    static async registerEditMovement(invoiceId, balanceChange, userId, userName, companyId, session) {
        if (balanceChange === 0) return;

        const movement = new Movement({
            target: invoiceId,
            target_entity: 'Invoice',
            source: companyId,
            source_entity: 'Company',
            movement_type: 'sale_payment',
            amount: Math.abs(balanceChange),
            company: companyId,
            created_by: {
                _id: userId,
                name: userName
            }
        });

        await movement.save({ session });
    }

    /**
     * Registra un movimiento de archivado/desarchivado de factura
     */
    static async registerArchiveMovement(invoiceId, amount, action, reason, userId, userName, companyId, session) {
        const movement = new Movement({
            target: invoiceId,
            target_entity: 'Invoice',
            source: companyId,
            source_entity: 'Company',
            movement_type: 'sale_payment',
            amount: amount,
            company: companyId,
            created_by: {
                _id: userId,
                name: userName
            }
        });

        await movement.save({ session });
    }

    /**
     * Actualiza los pagos de la factura cuando cambia el total
     * @param {string} invoiceId - ID de la factura
     * @param {number} oldTotal - Total anterior de la factura
     * @param {number} newTotal - Nuevo total de la factura
     * @param {string} companyId - ID de la empresa
     * @param {Object} session - Sesión de MongoDB
     */
    static async updateInvoicePayments(invoiceId, oldTotal, newTotal, companyId, session) {
        console.log(`🔄 UpdateInvoicePayments - Invoice: ${invoiceId}, Old: ${oldTotal}, New: ${newTotal}`);
        
        if (oldTotal === newTotal) {
            console.log('⏭️ No hay cambio en el total, saltando actualización de pagos');
            return;
        }

        // Obtener todos los pagos de la factura
        const payments = await InvoicePayment.find({
            invoice_id: invoiceId,
            company: companyId,
            isArchived: false
        }).session(session);

        console.log(`📋 Encontrados ${payments.length} pagos para actualizar`);
        
        if (payments.length === 0) {
            console.log('⏭️ No hay pagos que actualizar');
            return;
        }

        const totalPayments = payments.reduce((sum, payment) => sum + payment.amount, 0);
        console.log(`💰 Total pagos actuales: ${totalPayments}`);
        
        // Estrategia: Ajustar proporcionalmente todos los pagos al nuevo total
        // Esto funciona tanto si el total aumenta como si disminuye
        if (totalPayments > 0) {
            const ratio = newTotal / totalPayments;
            console.log(`📊 Ratio de ajuste: ${ratio}`);
            
            for (const payment of payments) {
                const oldAmount = payment.amount;
                const newAmount = Math.round(payment.amount * ratio * 100) / 100; // Redondear a 2 decimales
                
                console.log(`💳 Actualizando pago ${payment._id}: ${oldAmount} → ${newAmount}`);
                
                const updatedPayment = await InvoicePayment.findByIdAndUpdate(
                    payment._id,
                    {
                        amount: newAmount,
                        payment_received: newAmount,
                        updatedAt: new Date()
                    },
                    { session, new: true }
                );
                
                console.log(`✅ Pago actualizado: ${updatedPayment.amount}`);
            }
        }
    }

    /**
     * Calcula el total de pagos realizados para una factura
     * @param {string} invoiceId - ID de la factura
     * @param {Object} session - Sesión de MongoDB
     * @returns {Promise<number>} - Total de pagos
     */
    static async calculateTotalPayments(invoiceId, session) {
        const payments = await InvoicePayment.find({
            invoice_id: invoiceId,
            isArchived: false
        }).select('amount').session(session);

        return payments.reduce((total, payment) => total + payment.amount, 0);
    }

    /**
     * Emite actualización de remisiones via socket
     * @param {string} companyId - ID de la empresa
     */
    static async emitRemissionUpdate(companyId) {
        try {
            const dayjs = require("dayjs");
            const io = require('../../socket/socket').getIO();
            
            if (!io) {
                console.log('Socket.io no está disponible para emitir actualización de remisiones');
                return;
            }

            // Obtener remisiones actualizadas del día actual
            const init_date = dayjs().startOf("day").toDate();
            const end_date = dayjs().endOf("day").toDate();

            const updatedRemissions = await Invoice.find({
                company: companyId,
                invoice_type: "remission",
                createdAt: {
                    $gte: init_date,
                    $lte: end_date,
                }
            })
            .populate({
                path: "customer",
                select: { name: 1 }
            })
            .populate({
                path: "table",
                select: { name: 1, _id: 1 }
            })
            .sort({ remission_number: -1 })
            .select({ invoice_type: 1, electronic_document: 1, remission_number: 1, total: 1, balance: 1, created_by: 1, createdAt: 1 })
            .lean();

            // Emitir a todos los clientes de la empresa
            const COMPANY_ROOM_NAME = `${companyId}`;
            io.to(COMPANY_ROOM_NAME).emit("retail_remission_list", updatedRemissions);
            console.log(`Enviadas ${updatedRemissions.length} remisiones actualizadas a todos los clientes de la empresa ${companyId}`);

        } catch (error) {
            console.error('Error al emitir actualización de remisiones:', error);
        }
    }
}

module.exports = EditRemission;
