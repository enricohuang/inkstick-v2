@startuml
skinparam footerFontName Editorial
<style>
title { FontName Editorial; FontSize 26 }
legend { FontName Editorial }
</style>
title Dispatch register
legend Reference R107
footer Processing desk
class Shipment
class Receipt
Shipment -- Receipt : records
@enduml
