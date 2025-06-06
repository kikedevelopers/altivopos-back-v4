const { gql } = require('graphql-tag');
const ObjectIdScalar = require('../scalar_types/ObjectIdScalar');
const InvoiceDef = require('./global/Invoice');
const Invoicing = require('../../controllers/InvoicingController/classes/Invoicing');


const billing_type_defs = gql`
  scalar ObjectId
  ${InvoiceDef}
  type Query {
    getInvoice(invoice_id: ObjectId): Invoice
  }
`;

const billing_resolvers = {
    Query: {
        getInvoice: async (_, { invoice_id }, { user_data }) => {
            const { company_id } = (user_data?.context || {})
            const invoice = await Invoicing.invoiceDetails({ invoice_id, company_id })
            return invoice
        },
    },

    //   Mutation: {
    //     createOrder: async (_, { input }, { user_data }) => {
    //       const new_order = await Restaurant.saveOrder({...input, ...user_data?.context})
    //       return new_order
    //     },
    //     closeOrder: async (_, { input }, { user_data }) => {
    //       const closed_order = await Restaurant.closeOrder({...input, ...user_data?.context})
    //       return closed_order
    //     }
    //   },

    // Registrar el escalar ObjectId
    ObjectId: ObjectIdScalar
};

module.exports = {
    billing_type_defs,
    billing_resolvers
};