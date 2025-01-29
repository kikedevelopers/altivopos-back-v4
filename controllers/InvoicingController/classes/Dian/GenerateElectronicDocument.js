
module.exports = class GenerateElectronicDocument {
    constructor(params) {
        const { session=undefined } = (params || {})
        this.model_invoice = require('../../../../database/models/Invoices');
        this.HttpError = require('../../../../classes/HttpError');
        
        this.apidian_token = undefined;
        this.electronic_biller = null;
        this.company_id = null;
        this.invoice_id = null;
        this.user = null;
        this.session = session;
    }

    async exec(payload){
        try {
            console.time("Tiempo de respuesta")
            const { apidian_token, _id, user, company_id } = (payload || {})

            this.company_id = company_id;
            this.invoice_id = _id;
            this.user = user;
            this.apidian_token = apidian_token;

            const ValidateElectronicInvoice = require('./ValidateElectronicInvoice')
            const validate = new ValidateElectronicInvoice({ type_document_id: 1 })
            const data = validate.exec(payload)
            await this.getElectronicBiller() // Obtener facturador electronico
            const consecutive = await this.nextConsecutive(data.type_document_id)
            data.number = consecutive
            data.resolution_number = this.electronic_biller['resolution']['resolution']
            const electronic_document = await this.sendDocument(data)
            await this.writeElectronicInvoiceData(electronic_document)
            console.timeEnd("Tiempo de respuesta")
            // console.log("D;")
        } catch (error) {
            throw error
        }
    }

    async sendDocument(document ) {
        try {
            const axios = require('axios')
            const getEnv = require('../../../../utils/getEnv')
            const ELECTRONIC_BILLING_HOST = getEnv("ELECTRONIC_BILLING_HOST")
            if( Boolean(ELECTRONIC_BILLING_HOST) === false ) throw new this.HttpError("No se encontró el HOST de facturación electronica.", 400, 'VALIDATION_ERROR')
            const resp = await axios.post(`${ELECTRONIC_BILLING_HOST}/invoice`, document, {
                headers: {
                    Authorization: `Bearer ${this.apidian_token}`
                }
            })
            const { ResponseDian={}, urlinvoicexml="", cufe="", QRStr="" } = (resp?.data || {})
            const { Body } = (ResponseDian['Envelope'] || {})
            const { IsValid=false, StatusCode="" } = (Body?.SendBillSyncResponse?.SendBillSyncResult || {})
            const IsApproved = (['true', true].includes(IsValid) && StatusCode === '00')
            if( IsApproved === false ) throw new this.HttpError("No se pudo registrar la factura electronica.", 400, 'VALIDATION_ERROR')
            
            const result = {
                consecutive: QRStr.split('\n')[0].split(':')[1].trim(),
                invoice: urlinvoicexml.split('.')[0],
                cufe,
                qrurl: QRStr.split('\n').pop(),
                created_by: {
                    _id: this.user._id,
                    name: this.user.full_name,
                }
            }

            return result
        } catch (error) {
            throw error
        }
    }

    async nextConsecutive (type_document_id) {
        try {
            const axios = require('axios')
            const getEnv = require('../../../../utils/getEnv')
            const ELECTRONIC_BILLING_HOST = getEnv("ELECTRONIC_BILLING_HOST")

            if( Boolean(ELECTRONIC_BILLING_HOST) === false ) throw new this.HttpError("No se encontró el HOST de facturación electronica.", 400, 'VALIDATION_ERROR')
            
            const payload = {
                type_document_id,
                prefix: this.electronic_biller['resolution']['prefix']
            }
            const resp = await axios.post(`${ELECTRONIC_BILLING_HOST}/next-consecutive`, payload,{
                headers: {
                    Authorization: `Bearer ${this.apidian_token}`
                }
            })
            const { success=false, number } = (resp.data || {})
            if( (success === false) ) throw new this.HttpError("No se pudo obtener el consecutivo de la factura electronica.", 400, 'VALIDATION_ERROR')
            return number
        } catch (error) {
            throw error
        }
    }

    async getElectronicBiller () {
        try {
            
            if( (this.apidian_token === undefined) && (typeof this.apidian_token !== "string") && (this.apidian_token.length <= 8) ) throw new this.HttpError("El token de apidian no es valido.", 400, 'VALIDATION_ERROR')

            const SequelizeModel = require('../../../../database/mysql/models/SequelizeModel')
            const User = SequelizeModel('users')
            const Company = SequelizeModel('companies')
            const Resolution = SequelizeModel('resolutions')

            User.hasOne(Company, { foreignKey: { name: 'user_id', allowNull: false }, });
            Company.belongsTo(User, { foreignKey: 'user_id' });

            Company.hasOne(Resolution, { foreignKey: { name: 'company_id', allowNull: false } });
            Resolution.belongsTo(Company, { foreignKey: 'company_id' });

            const biller = await User.findOne({
                where: { api_token: this.apidian_token },
                attributes: ['id', 'name', 'email', 'created_at'],
                include: [
                    {
                        model: Company,
                        attributes: ['id', 'identification_number', 'dv'],
                        include: [
                            { model: Resolution, attributes: ['id', 'prefix', 'resolution', 'resolution_date', 'from', 'to'] }
                        ]
                    }
                ]
            })

            if( Boolean(biller) === false ) throw new this.HttpError("No se encontró un usuario facturador electrónico valido.", 400, 'VALIDATION_ERROR')

            if( Boolean(biller['company.id']) === false ) throw new this.HttpError("El usuario facturador electrónico no tiene un negocio configurado.", 400, 'VALIDATION_ERROR')

            if( Boolean(biller['company.resolution.id']) === false ) throw new this.HttpError("El usuario facturador electrónico no tiene una resolución configurada.", 400, 'VALIDATION_ERROR')
            
            const resp = {
                id: biller.id,
                name: biller.name,
                email: biller.email,
                created_at: biller.created_at,
                company:{
                    id: biller['company.id'],
                    identification_number: biller['company.identification_number'],
                    dv: biller['company.dv'],
                },
                resolution: {
                    id: biller['company.resolution.id'],
                    prefix: biller['company.resolution.prefix'],
                    resolution: biller['company.resolution.resolution'],
                    resolution_date: biller['company.resolution.resolution_date'],
                    from: biller['company.resolution.from'],
                    to: biller['company.resolution.to'],
                }
            }

            this.electronic_biller = resp;

            return resp

        } catch (error) {
            throw error
        }
    }

    async writeElectronicInvoiceData(data) {
        try {
            const invoice = await this.model_invoice.findOneAndUpdate({ _id: this.invoice_id, company: this.company_id },{
                $set: { electronic_document: data }
            }, { new: true })
            console.log(invoice)
        } catch (error) {
            throw error
        }
    }

}