module.exports = class UpdateCompanySetting{
    constructor({ company_id }){
        this.isValidObjectId = require('mongoose').isValidObjectId;
        this.HttpError = require('../../../classes/HttpError');
        this.model_company_config= require('../../../database/models/CompanyConfig');
        this.company_id = company_id;
    }

    async updatePointOfSaleType({ company_id, type_point_of_sale, user }){
        try {
            const company_oid = this.#company_oid(company_id)
            const resp = await this.model_company_config.findOneAndUpdate({ company: company_oid },
                { $set: {
                    pos: type_point_of_sale
                }
            }, { new: true })
            .select({ company: 0, updatedAt: 0 })
            .populate({ path: 'pos' })
            .lean()

            // Si se selecciona restaurante, crear datos por defecto (idempotente)
            const TypePointOfSales = require('../../../database/models/TypePointOfSales')
            const posDoc = await TypePointOfSales.findById(type_point_of_sale).lean()
            const posValue = String(posDoc?.value || '').toLowerCase()

            if (posValue === 'rest1') {
                const Category = require('../../../database/models/Category')
                const Tables = require('../../../database/models/Tables')
                const Product = require('../../../database/models/Product')
                const Packaging = require('../../../database/models/Packaging')

                const createdBy = {
                    _id: user?._id,
                    name: [user?.name, user?.last_name].filter(Boolean).join(' ') || (user?.name || 'Administrador')
                }

                // Categorías: varios, menu, bebidas
                const ensureCategory = async (name) => {
                    const found = await Category.findOne({
                        name: { $regex: `^${name}$`, $options: 'i' },
                        company: company_oid,
                        isArchived: false,
                    }).lean()
                    if (found) return found
                    const [created] = await Category.create([
                        { name, company: company_oid, created_by: createdBy }
                    ])
                    return created
                }

                const catVarios = await ensureCategory('varios')
                const catMenu = await ensureCategory('menu')
                const catBebidas = await ensureCategory('bebidas')

                // Mesas: mesa 1, mesa 2, mostrador
                const defaultTables = ['mesa 1', 'mesa 2', 'mostrador']
                for (const tName of defaultTables) {
                    const exists = await Tables.countDocuments({
                        name: { $regex: `^${tName}$`, $options: 'i' },
                        company: company_oid,
                        isArchived: false,
                    })
                    if (exists === 0) {
                        await Tables.create([{ name: tName, company: company_oid, state: 'free', created_by: createdBy }])
                    }
                }

                // Productos por defecto
                const unidadPackaging = await Packaging.findOne({
                    name: { $regex: '^UNIDAD$', $options: 'i' },
                    company: company_oid,
                    isArchived: false,
                }).lean()

                // Consecutivo base seguro por compañía
                const lastProduct = await Product.findOne({ company: company_oid })
                    .sort({ consecutive: -1 })
                    .select({ consecutive: 1 })
                    .lean()
                let nextCons = ((lastProduct?.consecutive || 0) + 1)

                const ensureProduct = async ({ name, cost, sale_price, category }) => {
                    const exists = await Product.countDocuments({
                        name: { $regex: `^${name}$`, $options: 'i' },
                        company: company_oid,
                        isArchived: false,
                    })
                    if (exists > 0) return
                    const profit = Math.max((sale_price - cost), 0)
                    const percentage = (sale_price > 0) ? ((profit / sale_price) * 100) : 0
                    await Product.create([
                        {
                            name,
                            description: '',
                            stock: 0,
                            min_stock: 0,
                            cost,
                            prices: [{ sale_price, profit, percentage }],
                            isCompound: false,
                            sell_out_of_stock: true,
                            company: company_oid,
                            category: category?._id,
                            consecutive: nextCons++,
                            packaging: unidadPackaging?._id,
                        }
                    ])
                }

                await ensureProduct({ name: 'agua', cost: 1000, sale_price: 2000, category: catBebidas })
                await ensureProduct({ name: 'coca-cola', cost: 3000, sale_price: 5000, category: catBebidas })
                await ensureProduct({ name: 'hamburguesa', cost: 8000, sale_price: 12000, category: catMenu })
                await ensureProduct({ name: 'menu ejecutivo', cost: 12000, sale_price: 18000, category: catMenu })
            }

            return resp
        } catch (error) {
            throw error
        }
    }

    async toggleElectronicBillingMode({ company_id }){
        try {
            const company_oid = this.#company_oid(company_id)
            const config = await this.model_company_config.findOne({ company: company_oid }).select({ is_electronic_billing_active: 1 })
            if( !config ) throw new this.HttpError('No se ha encontrado la configuración del negocio.', 404, 'NOT_FOUND')
            config.is_electronic_billing_active = !Boolean(config?.is_electronic_billing_active)
            await config.save()
            return config
        } catch (error) {
            throw error
        }
    }

    #company_oid(company_id){
        const company_oid = this.company_id || company_id
        if( this.isValidObjectId(company_oid) === false ) throw new this.HttpError('El identificador del negocio no es valido.', 400, 'INVALID_ID')
        return company_oid
    }
}