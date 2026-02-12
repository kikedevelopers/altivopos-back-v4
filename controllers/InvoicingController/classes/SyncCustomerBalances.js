module.exports = class SyncCustomerBalances {
    constructor() {}

    /**
     * Recalcula el balance de todos los clientes de una empresa
     * basándose en las facturas de crédito pendientes reales.
     * Corrige discrepancias entre customer.balance y la suma real de facturas a crédito.
     */
    static async exec(payload) {
        const Customer = require('../../../database/models/Customer');
        const Invoices = require('../../../database/models/Invoices');
        const Validation = require('../../../classes/Validation');

        const { company_id, customer_id } = (payload || {});
        const company_oid = Validation.oid(company_id, 'El identificador de la empresa es requerido.');

        // Filtro base: facturas de crédito activas
        const matchFilter = {
            company: company_oid,
            invoice_type: 'remission',
            'credit_info.is_credit': true,
            isArchived: false,
            customer: { $ne: null }
        };

        // Si se especifica un cliente, filtrar solo ese
        if (customer_id) {
            matchFilter.customer = Validation.oid(customer_id, 'El identificador del cliente no es válido.');
        }

        // Calcular la deuda real de cada cliente desde las facturas
        // Usa el campo balance de la factura (mantenido por el sistema de pagos)
        const realBalances = await Invoices.aggregate([
            { $match: matchFilter },
            {
                $group: {
                    _id: '$customer',
                    total_pending: { $sum: { $max: [0, '$balance'] } },
                    invoice_count: { $sum: 1 }
                }
            }
        ]);

        // Obtener clientes actuales para comparar
        const customerFilter = { company: company_oid };
        if (customer_id) {
            customerFilter._id = Validation.oid(customer_id);
        }
        const customers = await Customer.find(customerFilter)
            .select({ _id: 1, name: 1, balance: 1 })
            .lean();

        const customerMap = new Map(customers.map(c => [c._id.toString(), c]));
        const realBalanceMap = new Map(realBalances.map(r => [r._id.toString(), r]));

        const updates = [];
        const skipped = [];

        // Actualizar clientes que tienen facturas de crédito
        for (const [customerId, realData] of realBalanceMap) {
            const customer = customerMap.get(customerId);
            if (!customer) continue;

            const currentBalance = customer.balance || 0;
            const realBalance = realData.total_pending || 0;

            if (Math.abs(currentBalance - realBalance) > 0.01) {
                await Customer.updateOne(
                    { _id: customer._id },
                    { $set: { balance: Math.max(0, realBalance) } }
                );
                updates.push({
                    customer_id: customer._id,
                    name: customer.name,
                    old_balance: currentBalance,
                    new_balance: realBalance,
                    invoices: realData.invoice_count
                });
            } else {
                skipped.push({
                    customer_id: customer._id,
                    name: customer.name,
                    balance: currentBalance
                });
            }
        }

        // Clientes sin facturas de crédito pendientes pero con balance > 0
        for (const [customerId, customer] of customerMap) {
            if (realBalanceMap.has(customerId)) continue;
            if ((customer.balance || 0) > 0) {
                await Customer.updateOne(
                    { _id: customer._id },
                    { $set: { balance: 0 } }
                );
                updates.push({
                    customer_id: customer._id,
                    name: customer.name,
                    old_balance: customer.balance,
                    new_balance: 0,
                    invoices: 0
                });
            }
        }

        // Invalidar caché
        const Redis = require('../../../classes/Redis');
        await Redis.delete(`${company_oid}:pos_customers`);

        return {
            total_customers: customers.length,
            updated: updates.length,
            skipped: skipped.length,
            updates
        };
    }
};
