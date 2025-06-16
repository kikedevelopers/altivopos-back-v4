module.exports = ({ room_name, io, event_name, payload, user_type }) => {
    if( ["development"].includes(user_type) ){
        io.emit(event_name, payload);
        console.log(`Emitir a todos ${event_name}`)
    }else{
        io.to(room_name).emit(event_name, payload);
        console.log(`Emitir a sala ${room_name} ${event_name}`)
    }
}