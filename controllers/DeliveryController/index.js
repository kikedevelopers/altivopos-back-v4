const SaveDelivery = require('./classes/SaveDelivery')
const GetDelivery = require('./classes/GetDelivery')
const ArchivedDelivery = require('./classes/ArchivedDelivery')
const SaveShipping = require('./classes/SaveShipping')
const GetShipping = require('./classes/GetShipping')
const ListShippings = require('./classes/ListShippings')
const ArchivedShipping = require('./classes/ArchivedShipping')
const UpdateShipping = require('./classes/UpdateShipping')

module.exports = {
    SaveDelivery: async (payload) => { // Registrar o Actualizar empleado
        try {
            const saveDelivery = new SaveDelivery()
            return await saveDelivery.exec(payload)
        } catch (error) {
            throw error
        }
    },

    GetAllDelivery: async (payload) => { // Obtener empleado
        try {
            const getDeliveries = new GetDelivery()
            return await getDeliveries.all(payload)
        } catch (error) {
            throw error
        }
    },

    GetDelivery: async (payload) => { // Obtener empleado
        try {
            const getDelivery = new GetDelivery()
            return await getDelivery.one(payload)
        } catch (error) {
            throw error
        }
    },

    ArchivedDelivery: async (payload) => { // Obtener empleado
        try {
            const archivedDelivery = new ArchivedDelivery()
            return await archivedDelivery.exec(payload)
        } catch (error) {
            throw error
        }
    },

    SaveShipping: async (payload) => { // Guardar envío
        try {
            const saveShipping = new SaveShipping()
            return await saveShipping.exec(payload)
        } catch (error) {
            throw error
        }
    },

    UpdateShipping: async (payload) => { // Actualizar envío
        try {
            const updateShipping = new UpdateShipping()
            return await updateShipping.exec(payload)
        } catch (error) {
            throw error
        }
    },

    ArchivedShipping: async (payload) => { // Archivar / recuperar envío
        try {
            const archivedShipping = new ArchivedShipping()
            return await archivedShipping.exec(payload)
        } catch (error) {
            throw error
        }
    },

    ListShippings: async (payload) => { // Listar envíos paginados
        try {
            const listShippings = new ListShippings()
            return await listShippings.exec(payload)
        } catch (error) {
            throw error
        }
    },

    ShippingByInvoice: async (payload) => { // Obtener envío por factura
        try {
            const getShipping = new GetShipping()
            return await getShipping.exec(payload)
        } catch (error) {
            throw error
        }
    },
}