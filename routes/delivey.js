const routeLocals = require('../utils/RouteLocals')
const { SuccessResponse } = require('../utils/AppResponse')
const DeliveryController = require('../controllers/DeliveryController')

router.post('/SaveDelivery{/:delivery_id}', async (req, res) => {
    try {
        const body = req.body
        const { delivery_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await DeliveryController.SaveDelivery({
            ...body,
            employee_id,
            user,
            company_id
        })
        res.status(201).json(SuccessResponse({
            message: Boolean(delivery_id) ? 'Datos del delivery actualizados exitosamente.' : 'Delivery registrado exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetDeliveries', async (req, res) => {
    try {
        const { company_id } = routeLocals(req)
        const resp = await DeliveryController.GetAllDelivery({ company_id })
        res.status(200).json(SuccessResponse({
            message: 'Deliveries obtenidos exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetDelivery/{:delivery_id}', async (req, res) => {
    try {
        const { delivery_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await DeliveryController.GetDelivery({ company_id, delivery_id })
        res.status(200).json(SuccessResponse({
            message: 'Empleado obtenido exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.post('/ChangeDeliveryStatus/{:delivery_id}', requirePermissions(['edit_users'], { mode: 'any' }), async (req, res) => {
    try {
        const { delivery_id } = req.params
        const { company_id } = routeLocals(req)

        const resp = await DeliveryController.ArchivedDelivery({ company_id, delivery_id })
        res.status(200).json(SuccessResponse({
            message: (resp?.isArchived === true) ? 'Delivery archivado exitosamente' : 'Delivery recuperado exitosamente',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

module.exports = router;