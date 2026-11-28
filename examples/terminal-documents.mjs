import { iterateTextDocumentExports } from '@inkstick/core';

const source = `
@startuml(id=inventory) parcel-stock
class Parcel
class DeliveryBin
Parcel --> DeliveryBin: stored in
@enduml

@startuml(id=handoff) parcel-handoff
Loader -> Dispatch: Stage pallet
newpage Dispatch confirmation
Dispatch --> Loader: Bay assigned
@enduml
`;

for await (const result of iterateTextDocumentExports(source)) {
  console.log(result.artifact.fileName);
  process.stdout.write(result.text);
}
