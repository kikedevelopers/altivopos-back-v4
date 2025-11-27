const mongoose = require('mongoose');

const CreditNoteSchema = new mongoose.Schema({
    // Referencia a la factura original
    invoice: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice',
        required: true,
        index: true
    },

    // Información de la factura original para trazabilidad
    billing_reference: {
        invoice_number: {
            type: Number, // remission_number o order_number de la factura original
            required: true
        },
        cufe: {
            type: String, // CUFE de la factura original (si es electrónica)
            trim: true,
        },
        issue_date: {
            type: Date,
            required: true
        }
    },

    // Razón de la nota de crédito (requerido por DIAN)
    discrepancy_response: {
        correction_concept_id: {
            type: String, // Código DIAN (1-5)
            required: true,
            trim: true,
        },
        description: {
            type: String,
            required: true,
            trim: true,
        }
    },

    // Número consecutivo de la nota de crédito
    credit_note_number: {
        type: Number,
        required: true,
        index: true
    },

    // Cliente (copiado de la factura original)
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
    },

    // Totales
    subtotal: {
        type: Number,
        default: 0
    },
    total: {
        type: Number,
        required: true,
        default: 0
    },

    // Líneas de la nota de crédito
    credit_note_lines: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InvoiceLine'
    }],

    // Documento electrónico (si se envía a DIAN)
    electronic_document: {
        fac_code: {
            type: String,
            trim: true,
        },
        cufe: { // En realidad es CUDE para notas de crédito
            type: String,
            trim: true,
        },
        verification_url: {
            type: String,
            trim: true,
        },
        created_by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        }
    },

    // Empresa
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
        index: true
    },

    // Usuario que creó la nota de crédito
    created_by: {
        _id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },
        name: {
            type: String,
            trim: true
        }
    },

    // Observaciones adicionales
    observations: {
        type: String,
        trim: true
    },

    // Control
    isArchived: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

// Índices compuestos para búsquedas eficientes
CreditNoteSchema.index({ company: 1, createdAt: -1 });
CreditNoteSchema.index({ company: 1, credit_note_number: 1 }, { unique: true });
CreditNoteSchema.index({ invoice: 1, isArchived: 1 });

module.exports = mongoose.model('CreditNote', CreditNoteSchema);
