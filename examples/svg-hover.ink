@startuml
title Dispatch desk
skinparam pathHoverColor #8358a6
class Desk
class Courier
class Receipt
Desk --> Courier : dispatch
Courier --> Receipt : acknowledge
@enduml
