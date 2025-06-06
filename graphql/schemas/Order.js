const { gql } = require('graphql-tag');
const ObjectIdScalar = require('../scalar_types/ObjectIdScalar');
const Restaurant = require('../../controllers/InvoicingController/Restaurant/classes/Restaurant');
const InvoiceDef = require('./global/Invoice');

const closeOrderDef = `
  input CloseOrderInput {
    order_id: ObjectId!
    means_of_payment: ObjectId!
    amount: Float!
    payment_channel: ObjectId
    generate_electronic_invoice: Boolean
  }

  type InvoicePayment {
    _id: ObjectId!
    amount: Float!
    isArchived: Boolean!
  }

  type CloseOrderOutput {
    _id: ObjectId!
    invoice_type: String!
    total: Float!
    balance: Float!
    invoice_payments: [InvoicePayment]
    createdAt: Date!
    remission_number: Int!
  }
`

const order_type_defs = gql`
  scalar ObjectId

  ${InvoiceDef}
  
  type InvoiceLine {
    item_id: ObjectId!
    name: String!
    cost: Float!
    total: Float!
    subtotal: Float!
    profit: Float!
    margin: Float!
    invoiced_quantity: Int!
    observation: String
    item_totals: ItemTotals
    discount_totals: DiscountTotals
    pos_config: POSConfig
  }

  type ItemTotals {
    cost: Float!
    subtotal: Float!
    total: Float!
    profit: Float!
    margin: Float!
    discount: Float!
  }

  type DiscountTotals {
    base: Float
    amount: Float
    percentage: Float
    total_discount: Float
  }

  type POSConfig {
    price_mode: String!
    price_position: Int!
  }

  enum PriceMode {
    LIST
    CUSTOM
  }

  # Definimos objetos de entrada (inputs) para usar en mutaciones
  input InvoiceLineInput {
    item_id: ObjectId!
    name: String!
    cost: Float!
    total: Float!
    subtotal: Float!
    profit: Float!
    margin: Float!
    invoiced_quantity: Int!
    observation: String
    item_totals: ItemTotalsInput
    discount_totals: DiscountTotalsInput
    pos_config: POSConfigInput
  }

  input ItemTotalsInput {
    cost: Float!
    subtotal: Float!
    total: Float!
    profit: Float!
    margin: Float!
    discount: Float!
  }

  input DiscountTotalsInput {
    base: Float
    amount: Float
    percentage: Float
    total_discount: Float
  }

  input POSConfigInput {
    price_mode: String!
    price_position: Int!
  }

  input OrderInput {
    customer: ObjectId
    table: ObjectId
    invoice_lines: [InvoiceLineInput]
    subtotal: Float!
    discount: Float
    total: Float!
  }

  ${closeOrderDef}

  type Mutation {
    createOrder(input: OrderInput): Invoice
    closeOrder(input: CloseOrderInput): CloseOrderOutput
  }
`;

const order_resolvers = {
  // Query: {
  //   hello: () => "¡Hola mundo desde GraphQL!",
  // },

  Mutation: {
    createOrder: async (_, { input }, { user_data }) => {
      const new_order = await Restaurant.saveOrder({...input, ...user_data?.context})
      return new_order
    },
    closeOrder: async (_, { input }, { user_data }) => {
      const closed_order = await Restaurant.closeOrder({...input, ...user_data?.context})
      return closed_order
    }
  },

  // Registrar el escalar ObjectId
  ObjectId: ObjectIdScalar
};

module.exports = {
  order_type_defs,
  order_resolvers
};