module.exports = class Validation {
    constructor(){}
    
    static metadataTransform(data){
        const { user, company_id } = (data || {})
        
        if( Boolean(data?.company_id) === true ){
            data.company = company_id
        }

        if( Boolean(data?.user?._id) === true ){
            data.created_by = {
                _id: user._id,
                name: `${user.name} ${(user?.last_name || "")}`.trim()
            }
        }

        delete data.user
        delete data.company_id

        return { ...((data || {})) }
    }
}