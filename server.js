import express from "express";
import multer from "multer";
import ffmpeg from "fluent-ffmpeg";
import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

// Create directories if they don't exist
const dirs = ["uploads", "converted", "public/css"];
dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "uploads/");
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + "-" + file.originalname);
    },
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit
});

// Serve static files
app.use(express.static("public"));
app.use("/converted", express.static("converted"));

// Main page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "views", "index.html"));
});

// Video conversion endpoint
app.post("/convert-video", upload.single("video"), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "No video file uploaded" });
    }

    const inputPath = req.file.path;
    const outputFormat = req.body.format || "mp4";
    const outputFilename = `${Date.now()}-converted.${outputFormat}`;
    const outputPath = path.join("converted", outputFilename);

    // Video conversion using fluent-ffmpeg
    ffmpeg(inputPath)
        .output(outputPath)
        .videoCodec("libx264")
        .audioCodec("aac")
        .on("start", (command) => {
            console.log("FFmpeg process started:", command);
        })
        .on("progress", (progress) => {
            if (progress.percent) {
                console.log(
                    `Processing: ${Math.floor(progress.percent)}% done`
                );
            }
        })
        .on("end", () => {
            console.log("Video conversion finished");
            // Clean up input file
            fs.unlinkSync(inputPath);

            res.json({
                success: true,
                message: "Video converted successfully",
                downloadUrl: `/converted/${outputFilename}`,
                filename: outputFilename,
            });
        })
        .on("error", (err) => {
            console.error("Error during conversion:", err);
            // Clean up input file
            if (fs.existsSync(inputPath)) {
                fs.unlinkSync(inputPath);
            }
            res.status(500).json({
                error: "Video conversion failed",
                details: err.message,
            });
        })
        .run();
});

// Image conversion endpoint
app.post("/convert-image", upload.single("image"), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: "No image file uploaded" });
    }

    const inputPath = req.file.path;
    const outputFormat = req.body.format || "png";
    const outputFilename = `${Date.now()}-converted.${outputFormat}`;
    const outputPath = path.join("converted", outputFilename);

    try {
        // Image conversion using Sharp
        let pipeline = sharp(inputPath);

        // Apply format conversion with appropriate options
        switch (outputFormat.toLowerCase()) {
            case "jpeg":
            case "jpg":
                pipeline = pipeline.jpeg({ quality: 90 });
                break;
            case "png":
                pipeline = pipeline.png({ compressionLevel: 6 });
                break;
            case "webp":
                pipeline = pipeline.webp({ quality: 90 });
                break;
            case "avif":
                pipeline = pipeline.avif({ quality: 80 });
                break;
            case "tiff":
                pipeline = pipeline.tiff();
                break;
            default:
                pipeline = pipeline.png();
        }

        await pipeline.toFile(outputPath);

        // Clean up input file
        fs.unlinkSync(inputPath);

        res.json({
            success: true,
            message: "Image converted successfully",
            downloadUrl: `/converted/${outputFilename}`,
            filename: outputFilename,
        });
    } catch (error) {
        console.error("Error during image conversion:", error);
        // Clean up input file
        if (fs.existsSync(inputPath)) {
            fs.unlinkSync(inputPath);
        }
        res.status(500).json({
            error: "Image conversion failed",
            details: error.message,
        });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
