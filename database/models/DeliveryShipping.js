const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  invoice: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Invoice',
    required: true,
  },
  variable_expense: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VariableExpense',
    default: null,
  },
  delivery: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Delivery',
    required: true,
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
  },
  created_by: {
    _id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      trim: true,
      required: true,
    }
  },
  payer_mode: { // 'cash' (en caja) | 'destination' (pago en destino)
    type: String,
    enum: ['cash','destination'],
    required: true,
  },
  amount: {
    type: Number,
    min: 0,
    required: true,
    default: 0,
  },
  balance: {
    type: Number,
    default: 0,
  },
  isArchived: {
    type: Boolean,
    required: true,
    default: false,
  }
}, { timestamps: true, collection: 'delivery_shippings', versionKey: false, autoIndex: true });

schema.index({ company: 1, createdAt: -1 });
schema.index({ company: 1, invoice: 1 });
schema.index({ company: 1, delivery: 1 });

module.exports = mongoose.model("DeliveryShipping", schema);
