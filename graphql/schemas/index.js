const { mergeTypeDefs, mergeResolvers } = require('@graphql-tools/merge');
const { makeExecutableSchema } = require('@graphql-tools/schema');

// Schemas
const { order_type_defs, order_resolvers } = require('./Order');

const typeDefs = mergeTypeDefs([
    order_type_defs,
]);

const resolvers = mergeResolvers([
    order_resolvers,
]);

const schema = makeExecutableSchema({
    typeDefs,
    resolvers,
});

module.exports = schema;
