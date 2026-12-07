import CoreImage
import Foundation
import Vision

let arguments = CommandLine.arguments
guard arguments.count == 3 else {
    fatalError("Usage: swift scripts/mask-generated-wardrobe.swift <source directory> <mask directory>")
}

let source = URL(fileURLWithPath: arguments[1], isDirectory: true)
let destination = URL(fileURLWithPath: arguments[2], isDirectory: true)
let files = FileManager.default
let context = CIContext()
let gray = CGColorSpaceCreateDeviceGray()

for shape in try files.contentsOfDirectory(at: source, includingPropertiesForKeys: nil).sorted(by: { $0.path < $1.path }) {
    guard shape.lastPathComponent.hasPrefix("shape-") else { continue }
    let output = destination.appendingPathComponent(shape.lastPathComponent)
    try files.createDirectory(at: output, withIntermediateDirectories: true)

    let images = try files.contentsOfDirectory(at: shape, includingPropertiesForKeys: nil)
    for image in images.sorted(by: { $0.path < $1.path }) where image.pathExtension == "webp" {
        try autoreleasepool {
            let target = output.appendingPathComponent(image.deletingPathExtension().lastPathComponent + ".png")
            if files.fileExists(atPath: target.path) { return }

            let request = VNGenerateForegroundInstanceMaskRequest()
            let handler = VNImageRequestHandler(url: image)
            try handler.perform([request])
            guard let result = request.results?.first, !result.allInstances.isEmpty else {
                throw CocoaError(.fileReadCorruptFile, userInfo: [NSFilePathErrorKey: image.path])
            }

            let buffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
            let mask = CIImage(cvPixelBuffer: buffer, options: [.colorSpace: NSNull()])
            try context.writePNGRepresentation(of: mask, to: target, format: .L8, colorSpace: gray)
        }
    }
    print("Masks ready: \(shape.lastPathComponent)")
}
