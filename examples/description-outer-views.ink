@startuml
title Envelope dispatch
component Intake
component Index
component Archive
Intake #--+ Index : register envelope
Index ==>> Archive : transmit file
Intake --> Archive : shipment service
@enduml
