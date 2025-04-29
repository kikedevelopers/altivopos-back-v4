const { ApolloServer } = require('@apollo/server');
const { expressMiddleware } = require('@apollo/server/express4');
const schema = require('./schemas');

const setupApolloServer = async (app) => {
    const server = new ApolloServer({
        schema,
        formatError: (error) => {
            console.error('Error GraphQL:', error);
            return error;
        },
    });

    await server.start();

    app.use(
        '/graphql',
        expressMiddleware(server, {
            context: async ({ req }) => {
                const securityStrategy = require('../middlewares/GQLSecurityStrategy')
                const user_data = await securityStrategy(req)
                return {user_data}
            },
        })
    );

    console.log('Servidor GraphQL configurado en /graphql');
}

module.exports = setupApolloServer; 