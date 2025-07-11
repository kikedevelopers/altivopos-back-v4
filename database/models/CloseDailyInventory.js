const mongoose = require('mongoose')
const Schema = mongoose.Schema

const CloseDailyInventorySchema = new Schema({
    company: {
        type: Schema.Types.ObjectId,
        ref: 'Company',
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    status: {
        type: String,
        enum: ['open', 'closed'],
        default: 'closed'
    },
    created_by: {
        _id: {
            type: Schema.Types.ObjectId,
            ref: 'User'
        },
        name: String
    },
    initial_inventory: {
        type: Number,
        default: 0
    },
    final_inventory: {
        type: Number,
        default: 0
    },
    sales_total: {
        type: Number,
        default: 0
    },
    cost_total: {
        type: Number,
        default: 0
    },
    profit_total: {
        type: Number,
        default: 0
    },
    purchases_total: {
        type: Number,
        default: 0
    },
    returns_total: {
        type: Number,
        default: 0
    },
    inventory_details: [{
        product: {
            type: Schema.Types.ObjectId,
            ref: 'Product'
        },
        product_name: String,
        initial_stock: Number,
        final_stock: Number,
        sales_quantity: Number,
        purchases_quantity: Number,
        cost: Number,
        sales_value: Number,
        purchases_value: Number,
        profit: Number
    }]
}, {
    timestamps: true
})

// Índices para mejorar el rendimiento de las consultas
CloseDailyInventorySchema.index({ company: 1, date: -1 })
CloseDailyInventorySchema.index({ date: -1 })

module.exports = mongoose.model('CloseDailyInventory', CloseDailyInventorySchema)