module.exports = class FindInvoice {
    constructor({ session=undefined }){
        this.session = session;
        this.HttpError = require('../../../classes/HttpError');
        this.isValidObjectId = require('mongoose').isValidObjectId
    }
    
    async getRemission(payload){
        const Invoice = require('../../../database/models/Invoices')
        const { company_id, remission_id } = payload

        if(  this.isValidObjectId(company_id) === false ) throw new this.HttpError("El identificador del negocio no es valido.", 400)
        if(  this.isValidObjectId(remission_id) === false ) throw new this.HttpError("El identificador de la remisión no es valido.", 400)

        const invoice = await Invoice.findOne({
            _id: remission_id,
            company: company_id,
            invoice_type: 'remission'
        })
        .session(this.session)
        .select({ updatedAt: 0, company: 0 })
        .populate({
            path: 'invoice_lines',
            select: { updatedAt: 0, createdAt: 0, company: 0, invoice_id: 0 }
        })
        .populate({
            path: 'invoice_payments',
            select: { updatedAt: 0, company: 0, invoice_id: 0, ref_model: 0 }
        })
        .lean()

        return invoice
    }

}