
module.exports = ({ socket, io }) => {

    socket.on('pos_initial_data', async () => {
        try {
            const Product = require("../../controllers/ProductController/classes/Product");
            const Customer = require("../../controllers/CustomerController/classes/Customer");

            const { company } = (socket?.locals || {})
            const room_name = `${company?._id}`

            /** init get products */
            const product = new Product()
            const products = await product.pos({  company_id: (company?._id) })
            /** end get products */

            /** init get customers */
            const customer = new Customer()
            const customers = await customer.pos({  company_id: (company?._id) })
            /** end get customer */

            io.to(room_name).emit('emit:pos_initial_data', {
                products: (products || []),
                customers: (customers || []),
            });
        } catch (error) {
            throw error
        }
    })

}