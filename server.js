const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');
const products = require('./products.json');

const app = express();
const port = process.env.PORT || 3001;

// We use cors so our frontend can make requests to this backend
app.use(cors());
app.use(express.json());

// Initialize Google Gen AI client with the Gemini API key
const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Endpoint to handle recommendations
app.post('/api/recommend', async (req, res) => {
  console.log('Received request:', req.body);
  try {
    const { user_interest } = req.body;
    
    if (!user_interest) {
      return res.status(400).json({ error: 'user_interest is required' });
    }

    // 1. Filter products based on user interest using a simple search
    // We convert everything to lowercase to make the search case-insensitive
    const keywords = user_interest.toLowerCase().split(' ').filter(w => w.length > 2);
    
    let filteredProducts = products.filter(product => {
      const textToSearch = `${product.name} ${product.category} ${product.description}`.toLowerCase();
      // If any of the user's keywords match the product text, we include it
      return keywords.some(keyword => textToSearch.includes(keyword));
    });

    // Fallback: If no products match, we just take random 3 products to recommend
    if (filteredProducts.length === 0) {
      filteredProducts = [...products].sort(() => 0.5 - Math.random()).slice(0, 3);
    } else {
      // Limit to max 4 recommendations
      filteredProducts = filteredProducts.slice(0, 4);
    }

    // 2. Generate explanations using Gemini
    const recommendations = await Promise.all(
      filteredProducts.map(async (product) => {
        const prompt = `
          You are a Retail Smart Personalizer AI. 
          The user expressed the following interest: "${user_interest}".
          We are recommending the following product: 
          Name: ${product.name}
          Category: ${product.category}
          Description: ${product.description}
          
          Write a short, engaging 1-2 sentence explanation of why this specific product is a great match for their interest.
          Do not include any greeting or conversational filler. Just the explanation.
        `;

        try {
          const model = ai.getGenerativeModel({ model: 'gemini-1.5-pro' });
          const result = await model.generateContent(prompt);
          const response = await result.response;
          
          return {
            ...product,
            explanation: response.text()
          };
        } catch (error) {
          console.error(`Failed to generate explanation for ${product.name}:`, error);
          return {
            ...product,
            explanation: "We thought this product would be a great fit for you based on your interests."
          };
        }
      })
    );

    res.json({ recommendations });
    
  } catch (error) {
    console.error('Error processing recommendation:', error);
    res.status(500).json({ error: 'An error occurred while processing your request.' });
  }
});

app.listen(port, () => {
  console.log(`Backend server listening at http://localhost:${port}`);
});
