@startuml
participant Desk [[https://example.org/returns/desk]]
participant Ledger
Desk -> Ledger [[https://example.org/returns/record{Open the entry}]] : record [[https://example.org/returns/form Return form]]
Ledger -> Ledger[[#fields]] : check fields
Ledger --> Desk [[{Receipt is ready}]] : confirm
@enduml
