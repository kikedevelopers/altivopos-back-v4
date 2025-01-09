const SuccessResponse = ({ message="", payload=null }) => {
    return {
        success: true, message, payload,
    }
}

const ErrorResponse = ({ message="", payload=null }) => {
    return {
        success: false, message, payload,
    }
}

module.exports = {
    SuccessResponse,
    ErrorResponse,
}