const { SuccessResponse } = require('../utils/AppResponse')
const CategoryController = require('../controllers/CategoryController')
const routeLocals = require('../utils/RouteLocals')

const router = require('express').Router()
const { requirePermissions } = require('../middlewares/AccessControl')

router.post('/SaveCategory{/:category_id}', requirePermissions(['create_products','edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const body = req.body
        const { category_id } = req.params
        const { user, company_id } = routeLocals(req)

        const resp = await CategoryController.SaveCategory({
            ...body,
            category_id,
            user,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: Boolean(category_id) ? 'Categoría actualizada exitosamente.' : 'Categoría registrada exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})
router.post('/ChangeStatusCategory/:category_id', requirePermissions(['edit_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const { category_id } = req.params

        const resp = await CategoryController.ChangeStatusCategory({
            category_id,
            user,
            company_id
        })

        res.status(201).json(SuccessResponse({
            message: 'Categoría actualizada exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetCategories', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)

        const resp = await CategoryController.GetCategories({ user, company_id })

        res.status(201).json(SuccessResponse({
            message: 'Lista de categorías obtenida exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

router.get('/GetCategoriesByCompany', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)

        const resp = await CategoryController.GetCategoriesByCompany({ user, company_id })

        res.status(201).json(SuccessResponse({
            message: 'Lista de categorías obtenida exitosamente.',
            payload: resp
        }))
    } catch (error) {
        throw error
    }
})

router.get('/GetCategory/:category_id', requirePermissions(['view_products'], { mode: 'any' }), async (req, res) => {
    try {
        const { user, company_id } = routeLocals(req)
        const { category_id } = req.params

        const resp = await CategoryController.GetCategory({ user, company_id, category_id })

        res.status(201).json(SuccessResponse({
            message: 'Lista de categorías obtenida exitosamente.',
            payload: resp
        }))

    } catch (error) {
        throw error
    }
})

module.exports = router