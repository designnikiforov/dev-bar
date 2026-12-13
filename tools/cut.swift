import Foundation
import CoreGraphics
import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

// Готовит бутылки для игры: один предмет на картинке, прозрачный фон, без пустых полей.
//   cut trim   in out          у картинки уже есть прозрачность
//   cut center in out          на фото три бутылки, берём переднюю среднюю
//   cut vision in out x y w h  вырезать фон нейросетью macOS из указанной области

func load(_ path: String) -> CGImage {
    let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!
    return CGImageSourceCreateImageAtIndex(src, 0, nil)!
}

func pixels(_ img: CGImage) -> [UInt8] {
    var px = [UInt8](repeating: 0, count: img.width * img.height * 4)
    let ctx = CGContext(data: &px, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: img.width * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
    return px
}

func image(_ px: inout [UInt8], _ w: Int, _ h: Int) -> CGImage {
    let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    return ctx.makeImage()!
}

// Три бутылки на фото одинаковые: берём контур с чистого левого края крайней и переносим на переднюю среднюю.
func centerBottle(_ img: CGImage) -> CGImage {
    var px = pixels(img)
    let w = img.width, h = img.height
    func solid(_ x: Int, _ y: Int) -> Bool { x >= 0 && x < w && px[(y * w + x) * 4 + 3] > 90 }
    var lefts: [Int] = [], mids: [Int] = []
    for y in (h * 8 / 100)..<(h * 18 / 100) {
        var x = 0, runs: [Int] = []
        while x < w {
            if solid(x, y) {
                var e = x
                while solid(e + 1, y) { e += 1 }
                if e - x > 8 { runs.append((x + e) / 2) }
                x = e + 1
            } else { x += 1 }
        }
        if let first = runs.first, first < w * 4 / 10 { lefts.append(first) }
        if let mid = runs.min(by: { abs($0 - w / 2) < abs($1 - w / 2) }), abs(mid - w / 2) < w / 8 { mids.append(mid) }
    }
    let axisL = lefts.sorted()[lefts.count / 2], axisC = mids.sorted()[mids.count / 2]
    func top(_ axis: Int) -> Int { (0..<h).first { y in (-2...2).contains { solid(axis + $0, y) } }! }
    let topL = top(axisL), topC = top(axisC)
    var profile: [Int] = []
    for y in topL..<h {
        guard let edge = (0...axisL).first(where: { solid($0, y) }) else { profile.append(0); continue }
        profile.append(axisL - edge)
    }
    let raw = profile
    for d in 2..<(profile.count - 2) { profile[d] = raw[(d - 2)...(d + 2)].sorted()[2] }
    for y in 0..<h {
        let d = y - topC
        let half = d >= 0 && d < profile.count ? profile[d] : 0
        for x in 0..<w where half == 0 || abs(x - axisC) > half {
            for c in 0..<4 { px[(y * w + x) * 4 + c] = 0 }
        }
    }
    return image(&px, w, h)
}

func visionCut(_ img: CGImage) throws -> CGImage {
    let handler = VNImageRequestHandler(cgImage: img)
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let found = request.results?.first else { fatalError("предмет не найден") }
    let buffer = try found.generateMaskedImage(ofInstances: found.allInstances, from: handler, croppedToInstancesExtent: true)
    let ci = CIImage(cvPixelBuffer: buffer)
    return CIContext().createCGImage(ci, from: ci.extent)!
}

func trim(_ img: CGImage) -> CGImage {
    let px = pixels(img)
    let w = img.width, h = img.height
    var minX = w, minY = h, maxX = 0, maxY = 0
    for y in 0..<h { for x in 0..<w where px[(y * w + x) * 4 + 3] > 24 {
        minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
    } }
    return img.cropping(to: CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1))!
}

func shrink(_ img: CGImage, maxHeight: Int) -> CGImage {
    if img.height <= maxHeight { return img }
    let w = img.width * maxHeight / img.height
    let ctx = CGContext(data: nil, width: w, height: maxHeight, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.interpolationQuality = .high
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: maxHeight))
    return ctx.makeImage()!
}

let a = CommandLine.arguments
let mode = a[1]
var img = load(a[2])
if mode == "center" { img = centerBottle(img) }
if mode == "vision" {
    let r = a[4...7].map { Int($0)! }
    img = try visionCut(img.cropping(to: CGRect(x: r[0], y: r[1], width: r[2], height: r[3]))!)
}
img = shrink(trim(img), maxHeight: 640)
let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[3]) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dst, img, nil)
CGImageDestinationFinalize(dst)
print(URL(fileURLWithPath: a[3]).lastPathComponent, img.width, "x", img.height)
