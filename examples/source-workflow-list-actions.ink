@startuml
title Check a signed dispatch
start
- Open the handoff packet
* Confirm the package seal
** Capture the seal number
- Sign the handoff <<#LightGreen>>
- <size:28><&check> <<icon>>
stop
@enduml
