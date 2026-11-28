/* A source file can carry a diagram next to the declarations it describes. */
/// @startuml(id=parcel) dispatch-types
/// class Parcel
/// @pause
enum PlatformResult {
    NOT_SCANNED,
    // @append class Ticket
    CONFIRMED,
    // @append Parcel -- Ticket : issues
};
/// @unpause
/// class Clerk
/// Clerk --> Parcel : dispatches
/// @enduml
