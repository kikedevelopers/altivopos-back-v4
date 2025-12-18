const routeLocals = require('../utils/RouteLocals')
const { SuccessResponse } = require('../utils/AppResponse')
const { requirePermissions } = require('../middlewares/AccessControl')
const DeliveryController = require('../controllers/DeliveryController')

const router = require('express').Router()

// Crear / actualizar delivery
router.post(['/SaveDelivery', '/SaveDelivery/:delivery_id'], /* requirePermissions(['manage_cash'], { mode: 'any' }), */ async (req, res) => {
  try {
    const body = req.body
    const { delivery_id } = req.params
    const { user, company_id } = routeLocals(req)

    const resp = await DeliveryController.SaveDelivery({
      ...body,
      delivery_id,
      user,
      company_id
    })
    res.status(201).json(SuccessResponse({
      message: Boolean(delivery_id) ? 'Datos del delivery actualizados exitosamente.' : 'Delivery registrado exitosamente.',
      payload: resp
    }))
  } catch (error) { throw error }
})

// Listar deliveries
router.get('/GetDeliveries', /* requirePermissions(['view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const queries = req.query
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.GetAllDelivery({ company_id, ...queries })
    res.status(200).json(SuccessResponse({ message: 'Deliveries obtenidos exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

// Obtener delivery
router.get('/GetDelivery/:delivery_id', /* requirePermissions(['view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const { delivery_id } = req.params
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.GetDelivery({ company_id, delivery_id })
    res.status(200).json(SuccessResponse({ message: 'Delivery obtenido exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

// Alternar estado archivado
router.post('/ChangeDeliveryStatus/:delivery_id', /* requirePermissions(['edit_users'], { mode: 'any' }), */ async (req, res) => {
  try {
    const { delivery_id } = req.params
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.ArchivedDelivery({ company_id, delivery_id })
    res.status(200).json(SuccessResponse({
      message: (resp?.isArchived === true) ? 'Delivery archivado exitosamente' : 'Delivery recuperado exitosamente',
      payload: resp
    }))
  } catch (error) { throw error }
})

// Guardar envío (opcionalmente registra movimiento si paga en caja)
router.post('/SaveDeliveryShipping', /* requirePermissions(['manage_cash','view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const body = req.body
    const { user, company_id } = routeLocals(req)
    const resp = await DeliveryController.SaveShipping({ ...body, user, company_id })
    res.status(201).json(SuccessResponse({ message: 'Envío registrado exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

// Actualizar envío (editar domicilio)
router.post('/UpdateDeliveryShipping/:shipping_id', /* requirePermissions(['manage_cash','view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const body = req.body
    const { shipping_id } = req.params
    const { company_id, user } = routeLocals(req)
    const resp = await DeliveryController.UpdateShipping({ ...body, shipping_id, company_id, user })
    res.status(200).json(SuccessResponse({ message: 'Envío actualizado exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

// Archivar / recuperar envío
router.post('/ArchiveDeliveryShipping/:shipping_id', /* requirePermissions(['manage_cash','view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const { shipping_id } = req.params
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.ArchivedShipping({ shipping_id, company_id })
    res.status(200).json(SuccessResponse({
      message: (resp?.isArchived === true) ? 'Envío archivado exitosamente.' : 'Envío recuperado exitosamente.',
      payload: resp
    }))
  } catch (error) { throw error }
})

// Envío por factura
router.get('/GetInvoiceShipping/:invoice_id', /* requirePermissions(['view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const { invoice_id } = req.params
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.ShippingByInvoice({ company_id, invoice_id })
    res.status(200).json(SuccessResponse({ message: 'Envío obtenido exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

// Listar envíos paginados por rango de fechas
router.get('/ListShippings', /* requirePermissions(['view_reports','view_sales'], { mode: 'any' }), */ async (req, res) => {
  try {
    const queries = req.query
    const { company_id } = routeLocals(req)
    const resp = await DeliveryController.ListShippings({ company_id, ...queries })
    res.status(200).json(SuccessResponse({ message: 'Envíos obtenidos exitosamente.', payload: resp }))
  } catch (error) { throw error }
})

module.exports = router
