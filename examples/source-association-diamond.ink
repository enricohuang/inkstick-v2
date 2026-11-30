@startuml
class Parcel
class Cart
class Load
interface Traceable
diamond "Dispatch junction" as Junction implements Traceable
Parcel -- Junction
Cart -- Junction
Load -- Junction
@enduml
