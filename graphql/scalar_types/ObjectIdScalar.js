const { GraphQLScalarType, Kind } = require("graphql");
const { ObjectId } = require('mongoose').Types;

const ObjectIdScalar = new GraphQLScalarType({
    name: 'ObjectId',
    description: 'MongoDB ObjectId scalar type',
    serialize(value) {
        // Convertir ObjectId a string al enviar al cliente
        if (value instanceof ObjectId) {
            return value.toString();
        }
        if (typeof value === 'string') {
            return value;
        }
        return null;
    },
    parseValue(value) {
        // Convertir string a ObjectId al recibir del cliente
        return new ObjectId(value);
    },
    parseLiteral(ast) {
        if (ast.kind === Kind.STRING) {
            return new ObjectId(ast.value);
        }
        return null;
    }
});

module.exports = ObjectIdScalar;