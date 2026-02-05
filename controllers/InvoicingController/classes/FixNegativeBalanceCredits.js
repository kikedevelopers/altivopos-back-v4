/**
 * Clase para corregir facturas de crédito con balance incorrecto
 * 
 * Este proceso:
 * 1. Busca todas las facturas de crédito (credit_info.is_credit: true) que tengan pagos
 * 2. Recalcula el balance correcto como: total - sum(payments.amount)
 * 3. Compara con el balance almacenado y corrige si hay diferencia
 * 4. Retorna un log detallado de los créditos modificados
 */

const mongoose = require('mongoose');

module.exports = class FixNegativeBalanceCredits {
    constructor() {}

    static async exec(payload) {
        const InvoiceModel = require('../../../database/models/Invoices');
        const Validation = require('../../../classes/Validation');

        try {
            let { company_id } = (payload || {});

            // Validar company_id
            company_id = Validation.oid(company_id, "El identificador de la empresa es requerido.");

            const logMessages = [];
            
            const log = (message) => {
                logMessages.push(message);
            };

            log('='.repeat(80));
            log(`PROCESO: Corrección de Balances Incorrectos en Créditos`);
            log(`Fecha: ${new Date().toLocaleString('es-CO')}`);
            log(`Company ID: ${company_id}`);
            log('='.repeat(80));
            log('');

            // Buscar TODAS las facturas de crédito que tengan pagos registrados
            const invoicesWithPayments = await InvoiceModel.find({
                company: company_id,
                'credit_info.is_credit': true,
                isArchived: false,
                'invoice_payments.0': { $exists: true } // Que tenga al menos un pago
            })
            .select({
                _id: 1,
                order_number: 1,
                remission_number: 1,
                total: 1,
                balance: 1,
                invoice_payments: 1,
                customer: 1,
                createdAt: 1
            })
            .populate({
                path: 'invoice_payments',
                match: { isArchived: false },
                select: { amount: 1, createdAt: 1 }
            })
            .populate({
                path: 'customer',
                select: { name: 1 }
            })
            .lean();

            log(`📊 Facturas encontradas con pagos: ${invoicesWithPayments.length}`);
            log('');

            if (invoicesWithPayments.length === 0) {
                log('✅ No hay facturas con pagos que revisar.');
                return { 
                    success: true,
                    fixed: 0, 
                    errors: 0,
                    total: 0,
                    log: logMessages.join('\n')
                };
            }

            let fixedCount = 0;
            let errorCount = 0;
            const details = [];

            log('-'.repeat(80));
            log('DETALLE DE CORRECCIONES:');
            log('-'.repeat(80));

            for (const invoice of invoicesWithPayments) {
                try {
                    // Calcular suma de pagos
                    const totalPayments = (invoice.invoice_payments || []).reduce(
                        (sum, payment) => sum + (payment?.amount || 0),
                        0
                    );

                    // Calcular balance correcto
                    const correctBalance = Math.max(0, invoice.total - totalPayments);

                    // Verificar si el balance es diferente (con tolerancia de 0.01 para errores de redondeo)
                    const balanceDifference = Math.abs(invoice.balance - correctBalance);
                    
                    if (balanceDifference > 0.01) {
                        // Log del cambio
                        log('');
                        log(`📄 Factura #${invoice.remission_number || invoice.order_number}`);
                        log(`   ID: ${invoice._id}`);
                        log(`   Cliente: ${invoice.customer?.name || 'Sin cliente'}`);
                        log(`   Fecha: ${new Date(invoice.createdAt).toLocaleDateString('es-CO')}`);
                        log(`   Total: $${invoice.total.toLocaleString('es-CO')}`);
                        log(`   Pagos: $${totalPayments.toLocaleString('es-CO')} (${invoice.invoice_payments?.length || 0} pagos)`);
                        log(`   Balance almacenado: $${invoice.balance.toLocaleString('es-CO')} ❌`);
                        log(`   Balance correcto: $${correctBalance.toLocaleString('es-CO')} ✅`);
                        log(`   Diferencia: $${balanceDifference.toLocaleString('es-CO')}`);

                        // Actualizar en la base de datos
                        const updateResult = await InvoiceModel.updateOne(
                            { _id: invoice._id },
                            { $set: { balance: correctBalance } }
                        );

                        if (updateResult.modifiedCount > 0) {
                            log(`   ✅ CORREGIDO`);
                            fixedCount++;
                            
                            details.push({
                                invoice_id: invoice._id,
                                invoice_number: invoice.remission_number || invoice.order_number,
                                customer: invoice.customer?.name || 'Sin cliente',
                                total: invoice.total,
                                payments: totalPayments,
                                old_balance: invoice.balance,
                                new_balance: correctBalance,
                                difference: balanceDifference,
                                status: 'fixed'
                            });
                        } else {
                            log(`   ⚠️ No se modificó (error en la actualización)`);
                            
                            details.push({
                                invoice_id: invoice._id,
                                invoice_number: invoice.remission_number || invoice.order_number,
                                status: 'not_modified'
                            });
                        }
                    }

                } catch (error) {
                    log(`   ❌ ERROR: ${error.message}`);
                    errorCount++;
                    
                    details.push({
                        invoice_id: invoice._id,
                        invoice_number: invoice.remission_number || invoice.order_number,
                        status: 'error',
                        error: error.message
                    });
                }
            }

            log('');
            log('='.repeat(80));
            log('RESUMEN FACTURAS:');
            log('='.repeat(80));
            log(`📊 Facturas revisadas: ${invoicesWithPayments.length}`);
            log(`✅ Facturas corregidas: ${fixedCount}`);
            log(`❌ Errores: ${errorCount}`);
            log('');

            // Recalcular y corregir el balance de los customers afectados
            log('='.repeat(80));
            log('CORRECCIÓN DE BALANCES DE CLIENTES:');
            log('='.repeat(80));
            log('');

            const CustomerModel = require('../../../database/models/Customer');
            
            // Obtener lista única de customers afectados
            const affectedCustomers = [...new Set(
                invoicesWithPayments
                    .filter(inv => inv.customer?._id)
                    .map(inv => inv.customer._id.toString())
            )];

            log(`👥 Clientes a revisar: ${affectedCustomers.length}`);
            log('');

            let customersFixed = 0;
            const customerDetails = [];

            for (const customerId of affectedCustomers) {
                try {
                    // Obtener información del cliente
                    const customer = await CustomerModel.findById(customerId)
                        .select('name balance')
                        .lean();

                    if (!customer) {
                        log(`⚠️ Cliente ${customerId} no encontrado`);
                        continue;
                    }

                    // Calcular el balance correcto sumando todos los balances de facturas de crédito activas
                    const creditInvoices = await InvoiceModel.aggregate([
                        {
                            $match: {
                                customer: new mongoose.Types.ObjectId(customerId),
                                company: company_id,
                                'credit_info.is_credit': true,
                                isArchived: false
                            }
                        },
                        {
                            $group: {
                                _id: null,
                                total_balance: { $sum: '$balance' }
                            }
                        }
                    ]);

                    const correctCustomerBalance = creditInvoices[0]?.total_balance || 0;
                    const currentBalance = customer.balance || 0;
                    const balanceDifference = Math.abs(currentBalance - correctCustomerBalance);

                    if (balanceDifference > 0.01) {
                        log(`👤 Cliente: ${customer.name}`);
                        log(`   ID: ${customerId}`);
                        log(`   Balance almacenado: $${currentBalance.toLocaleString('es-CO')} ❌`);
                        log(`   Balance correcto: $${correctCustomerBalance.toLocaleString('es-CO')} ✅`);
                        log(`   Diferencia: $${balanceDifference.toLocaleString('es-CO')}`);

                        // Actualizar el balance del cliente
                        const updateResult = await CustomerModel.updateOne(
                            { _id: customerId },
                            { $set: { balance: correctCustomerBalance } }
                        );

                        if (updateResult.modifiedCount > 0) {
                            log(`   ✅ CORREGIDO`);
                            customersFixed++;

                            customerDetails.push({
                                customer_id: customerId,
                                customer_name: customer.name,
                                old_balance: currentBalance,
                                new_balance: correctCustomerBalance,
                                difference: balanceDifference,
                                status: 'fixed'
                            });
                        } else {
                            log(`   ⚠️ No se modificó`);
                        }
                        log('');
                    }
                } catch (error) {
                    log(`❌ Error al procesar cliente ${customerId}: ${error.message}`);
                    log('');
                }
            }

            log('='.repeat(80));
            log('RESUMEN CLIENTES:');
            log('='.repeat(80));
            log(`👥 Clientes revisados: ${affectedCustomers.length}`);
            log(`✅ Clientes corregidos: ${customersFixed}`);
            log('');

            // Generar archivo Excel con los resultados
            const XLSX = require('xlsx');
            
            // Preparar datos para Excel
            const excelData = details.map(detail => ({
                'ID Factura': detail.invoice_id,
                'Número': detail.invoice_number,
                'Cliente': detail.customer || 'Sin cliente',
                'Total': detail.total || 0,
                'Pagos': detail.payments || 0,
                'Balance Anterior': detail.old_balance || 0,
                'Balance Correcto': detail.new_balance || 0,
                'Diferencia': detail.difference || 0,
                'Estado': detail.status === 'fixed' ? 'Corregido' : detail.status === 'error' ? 'Error' : 'No modificado',
                'Error': detail.error || ''
            }));

            // Crear workbook y worksheet
            const workbook = XLSX.utils.book_new();
            const worksheet = XLSX.utils.json_to_sheet(excelData);

            // Ajustar ancho de columnas
            worksheet['!cols'] = [
                { wch: 25 }, // ID Factura
                { wch: 10 }, // Número
                { wch: 30 }, // Cliente
                { wch: 15 }, // Total
                { wch: 15 }, // Pagos
                { wch: 18 }, // Balance Anterior
                { wch: 18 }, // Balance Correcto
                { wch: 15 }, // Diferencia
                { wch: 15 }, // Estado
                { wch: 30 }  // Error
            ];

            // Agregar worksheet al workbook
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Correcciones');

            // Agregar hoja de clientes corregidos
            if (customerDetails.length > 0) {
                const customerExcelData = customerDetails.map(detail => ({
                    'ID Cliente': detail.customer_id,
                    'Nombre': detail.customer_name,
                    'Balance Anterior': detail.old_balance || 0,
                    'Balance Correcto': detail.new_balance || 0,
                    'Diferencia': detail.difference || 0,
                    'Estado': detail.status === 'fixed' ? 'Corregido' : 'No modificado'
                }));
                const customerSheet = XLSX.utils.json_to_sheet(customerExcelData);
                customerSheet['!cols'] = [
                    { wch: 25 }, // ID Cliente
                    { wch: 30 }, // Nombre
                    { wch: 18 }, // Balance Anterior
                    { wch: 18 }, // Balance Correcto
                    { wch: 15 }, // Diferencia
                    { wch: 15 }  // Estado
                ];
                XLSX.utils.book_append_sheet(workbook, customerSheet, 'Clientes');
            }

            // Agregar hoja de resumen
            const summaryData = [
                { Campo: 'Facturas Revisadas', Valor: invoicesWithPayments.length },
                { Campo: 'Facturas Corregidas', Valor: fixedCount },
                { Campo: 'Errores Facturas', Valor: errorCount },
                { Campo: 'Clientes Revisados', Valor: affectedCustomers.length },
                { Campo: 'Clientes Corregidos', Valor: customersFixed },
                { Campo: 'Fecha', Valor: new Date().toLocaleString('es-CO') },
                { Campo: 'Company ID', Valor: company_id.toString() }
            ];
            const summarySheet = XLSX.utils.json_to_sheet(summaryData);
            summarySheet['!cols'] = [{ wch: 25 }, { wch: 30 }];
            XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen');

            // Convertir a buffer
            const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

            return {
                success: true,
                fixed: fixedCount,
                errors: errorCount,
                total: invoicesWithPayments.length,
                reviewed: invoicesWithPayments.length,
                customers_reviewed: affectedCustomers.length,
                customers_fixed: customersFixed,
                details,
                customer_details: customerDetails,
                log: logMessages.join('\n'),
                excel: excelBuffer.toString('base64'),
                filename: `correccion_balances_${new Date().toISOString().split('T')[0]}.xlsx`
            };

        } catch (error) {
            throw error;
        }
    }
}
