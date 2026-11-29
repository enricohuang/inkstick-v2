@startuml
boundary Dispatch
actor Clerk

Dispatch -> Clerk: Request a document tray
create queue "Release tray" as Tray <<pending>>
Clerk -> Tray: Prepare the release tray
create database "Stock register" as Register
Tray -> Register: Open a dispatch entry
Register --> Clerk: Confirm the saved entry
@enduml
