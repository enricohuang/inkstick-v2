@startuml
title Confirm a dispatched shipment
start
:Send confirmation request; <<sendSignal>> <<#PaleGreen>>
:reply: DispatchReceipt; <<objectSignal>>
:Wait for approval; <<timeEvent>>
:File the signed record; <<procedure>>
stop
@enduml
